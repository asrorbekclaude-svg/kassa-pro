const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Shajara: Tug'ish hujjati orqali tug'ilgan qo'zining ona/otasi qochirish
// yozuvidan, qolganlariga kartada qo'lda belgilanadi. Qo'lda belgilashda ona
// qo'y, ota qo'chqor, o'sha kompaniyadan va hayvonning avlodi emas bo'lishi
// shart; ona/ota bo'lib turgan hayvonning turi o'zgarmaydi, kartasi o'chmaydi.
test.describe.configure({ mode: 'serial' });

function addDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

test.describe('Livestock pedigree', () => {
  let api;
  let registry;
  let tag;
  let batchId;
  let receiptId;
  let matingId;
  const ids = {};
  const cards = {};

  const pedigree = async () => (await api.get('/api/livestock-pedigree')).json();
  const node = async (key) => (await pedigree()).find((r) => r.id === cards[key]);
  const card = async (key) => (await (await api.get('/api/livestock-animals')).json()).find((r) => r.id === cards[key]);

  async function addCard(key, sex, extra = {}) {
    const res = await api.post('/api/livestock-animals', {
      data: { name: `Nom ${key}`, tagNumber: `${tag}-${key}`, sex, breed: 'Hisori', ...extra },
    });
    expect(res.status(), await res.text()).toBe(201);
    cards[key] = (await res.json()).id;
    return cards[key];
  }

  // Generic PUT kartaning hamma maydonini kutadi - eski qiymatlar bilan.
  async function putCard(key, extra) {
    const row = await card(key);
    return api.put(`/api/livestock-animals/${cards[key]}`, {
      data: { name: row.name, tagNumber: row.tag_number, sex: row.sex, breed: row.breed, ...extra },
    });
  }

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();
    const users = await (await api.get('/api/users')).json();
    const adminUser = users.find((u) => u.login === 'admin');
    const create = async (route, data) => {
      const res = await api.post(`/api/${route}`, { data });
      expect(res.status(), await res.text()).toBe(201);
      return registry.track(route, (await res.json()).id);
    };
    ids.currencyId = await create('currencies', { name: `${tag}_UZS` });
    ids.branchId = await create('branches', { name: `${tag}_Branch`, parentId: adminUser.company_id });
    ids.regionId = await create('regions', { name: `${tag}_Region`, parentId: ids.branchId });
    ids.warehouseId = await create('warehouses', { name: `${tag}_W`, parentId: ids.regionId, warehouseType: 'partiya' });
    ids.supplierId = await create('suppliers', { name: `${tag}_S`, parentId: ids.regionId });
    batchId = await create('livestock-batches', {
      animalName: `${tag}_Qoy`,
      warehouseId: ids.warehouseId,
      currencyId: ids.currencyId,
      batchType: 'maxsus',
    });
  });

  test.afterAll(async () => {
    if (matingId) await api.delete(`/api/livestock-matings/${matingId}`);
    if (receiptId) await api.delete(`/api/livestock-receipts/${receiptId}`);
    // Avval bolalar (ona/ota kartasi bolasi bor paytda o'chmaydi).
    for (const key of ['grand', 'child2', 'child', 'late', 'mother', 'ram', 'ram2', 'ewe']) {
      if (!cards[key]) continue;
      await api.put(`/api/livestock-animals/${cards[key]}/parents`, { data: { motherId: null, fatherId: null } });
    }
    for (const key of ['grand', 'child2', 'child', 'late', 'mother', 'ram', 'ram2', 'ewe']) {
      if (cards[key]) await api.delete(`/api/livestock-animals/${cards[key]}`);
    }
    await registry.cleanup();
    await api.dispose();
  });

  test('a card can be created with its mother and father', async () => {
    await addCard('mother', 'qoy');
    await addCard('ram', 'qochqor');
    await addCard('child', 'qoy', { motherId: cards.mother, fatherId: cards.ram });

    const row = await card('child');
    expect(row).toMatchObject({ mother_id: cards.mother, father_id: cards.ram, is_born: false });
    const tree = await node('child');
    expect(tree).toMatchObject({ mother_id: cards.mother, father_id: cards.ram, parent_source: 'manual' });
    expect((await node('mother')).parent_source).toBeNull();
  });

  test('mother must be an ewe and father a ram, from the same company', async () => {
    const asMother = await api.post('/api/livestock-animals', {
      data: { name: 'x', tagNumber: `${tag}-bad1`, sex: 'qoy', motherId: cards.ram },
    });
    expect(asMother.status()).toBe(400);
    const asFather = await api.post('/api/livestock-animals', {
      data: { name: 'x', tagNumber: `${tag}-bad2`, sex: 'qoy', fatherId: cards.mother },
    });
    expect(asFather.status()).toBe(400);
    const missing = await api.post('/api/livestock-animals', {
      data: { name: 'x', tagNumber: `${tag}-bad3`, sex: 'qoy', motherId: 2147480000 },
    });
    expect(missing.status()).toBe(400);
    const garbage = await api.post('/api/livestock-animals', {
      data: { name: 'x', tagNumber: `${tag}-bad4`, sex: 'qoy', motherId: 'abc' },
    });
    expect(garbage.status()).toBe(400);
    const tags = (await (await api.get('/api/livestock-animals')).json()).map((r) => r.tag_number);
    expect(tags.filter((t) => t.startsWith(`${tag}-bad`))).toEqual([]);
  });

  test('an animal cannot be its own parent or descend from itself', async () => {
    await addCard('grand', 'qochqor', { motherId: cards.child });
    expect((await putCard('mother', { motherId: cards.mother })).status()).toBe(400);
    // mother -> child -> grand: nevarasi ham, qizi ham onasi bo'la olmaydi.
    expect((await putCard('mother', { fatherId: cards.grand })).status()).toBe(400);
    expect((await putCard('mother', { motherId: cards.child })).status()).toBe(400);
    expect((await api.put(`/api/livestock-animals/${cards.mother}/parents`, { data: { motherId: cards.child } })).status()).toBe(400);
    expect((await card('mother')).mother_id).toBeNull();
  });

  test('editing a card without parent keys keeps the links (old mobile app)', async () => {
    const res = await putCard('child', { breed: 'Qorako‘l' });
    expect(res.status(), await res.text()).toBe(200);
    expect(await card('child')).toMatchObject({ breed: 'Qorako‘l', mother_id: cards.mother, father_id: cards.ram });
    // Bo'sh qiymat - bog'lanishni olib tashlaydi.
    expect((await putCard('child', { fatherId: '' })).status()).toBe(200);
    expect(await card('child')).toMatchObject({ mother_id: cards.mother, father_id: null });
  });

  test('the parents endpoint changes only the parents', async () => {
    await addCard('ram2', 'qochqor');
    const res = await api.put(`/api/livestock-animals/${cards.child}/parents`, {
      data: { motherId: cards.mother, fatherId: cards.ram2 },
    });
    expect(res.status(), await res.text()).toBe(200);
    expect(await card('child')).toMatchObject({ breed: 'Qorako‘l', mother_id: cards.mother, father_id: cards.ram2 });
    const bad = await api.put(`/api/livestock-animals/${cards.child}/parents`, { data: { motherId: cards.ram } });
    expect(bad.status()).toBe(400);
  });

  test('a parent cannot change sex or be deleted', async () => {
    expect((await putCard('mother', { sex: 'qochqor' })).status()).toBe(400);
    expect((await putCard('ram2', { sex: 'qoy' })).status()).toBe(400);
    // Bolasi yo'q qo'chqorning turini o'zgartirish mumkin.
    expect((await putCard('ram', { sex: 'qoy' })).status()).toBe(200);
    expect((await putCard('ram', { sex: 'qochqor' })).status()).toBe(200);
    expect((await api.delete(`/api/livestock-animals/${cards.mother}`)).status()).toBe(400);
    expect((await card('mother')).id).toBe(cards.mother);
  });

  test('a lamb born through a birth record gets its parents from the mating', async () => {
    await addCard('ewe', 'qoy');
    let res = await api.post('/api/livestock-receipts', {
      data: {
        transactionDate: addDays(-10),
        livestockBatchId: batchId,
        supplierId: ids.supplierId,
        lines: [
          { animalId: cards.ewe, price: 100 },
          { animalId: cards.ram, price: 200 },
        ],
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    receiptId = (await res.json()).id;
    res = await api.post(`/api/livestock-batches/${batchId}/matings`, {
      data: { eweIds: [cards.ewe], ramId: cards.ram, matingDate: addDays(-150), expectedBirthDate: addDays(-1) },
    });
    expect(res.status(), await res.text()).toBe(201);
    const mating = (await (await api.get(`/api/livestock-batches/${batchId}/matings`)).json())[0];
    matingId = mating.id;

    let ewe = await node('ewe');
    expect(ewe.expected_birth_date).toBe(addDays(-1));
    expect(ewe.expected_father_id).toBe(cards.ram);
    expect(ewe.batch_name).toBe(`${tag}_Qoy`);

    res = await api.put(`/api/livestock-matings/${matingId}/birth`, {
      data: { birthDate: addDays(0), lambs: [{ tagNumber: `${tag}-lamb`, sex: 'qoy' }] },
    });
    expect(res.status(), await res.text()).toBe(200);
    const lamb = (await pedigree()).find((r) => r.tag_number === `${tag}-lamb`);
    cards.lamb = lamb.id;
    expect(lamb).toMatchObject({ mother_id: cards.ewe, father_id: cards.ram, parent_source: 'birth', birth_date: addDays(0) });
    expect(await card('lamb')).toMatchObject({ mother_id: cards.ewe, father_id: cards.ram, is_born: true });
    ewe = await node('ewe');
    expect(ewe.expected_birth_date).toBeNull();

    // Tug'ilgan qo'zining ona/otasini qo'lda o'zgartirib bo'lmaydi.
    expect((await api.put(`/api/livestock-animals/${cards.lamb}/parents`, { data: { motherId: cards.mother } })).status()).toBe(400);
    expect((await putCard('lamb', { motherId: cards.mother, fatherId: null })).status()).toBe(200);
    expect(await card('lamb')).toMatchObject({ mother_id: cards.ewe, father_id: cards.ram });
  });

  test('a birth cannot be undone while its lamb is someone else’s parent', async () => {
    await addCard('late', 'qochqor', { motherId: cards.lamb });
    expect((await api.delete(`/api/livestock-matings/${matingId}/birth`)).status()).toBe(400);
    expect((await api.put(`/api/livestock-animals/${cards.late}/parents`, { data: { motherId: null } })).status()).toBe(200);
    expect((await api.delete(`/api/livestock-matings/${matingId}/birth`)).status()).toBe(200);
    expect((await pedigree()).some((r) => r.tag_number === `${tag}-lamb`)).toBe(false);
    delete cards.lamb;
  });
});
