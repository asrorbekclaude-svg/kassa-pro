import 'package:flutter/material.dart';

import '../api_client.dart';
import '../models/models.dart';

/// Ma'lumotlar > Tg Account edit form. Edit-only - records are created by
/// the Telegram bot's /start flow (see [TgAccount]), the admin can only
/// correct the name/username/phone fields afterwards. Mirrors the web app's
/// renderTgAccountFormFields/collectFormPayload isTgAccount branch.
class TgAccountFormSheet extends StatefulWidget {
  final TgAccount existing;
  const TgAccountFormSheet({super.key, required this.existing});

  @override
  State<TgAccountFormSheet> createState() => _TgAccountFormSheetState();
}

class _TgAccountFormSheetState extends State<TgAccountFormSheet> {
  final _formKey = GlobalKey<FormState>();
  late final _firstNameController =
      TextEditingController(text: widget.existing.telegramFirstName ?? '');
  late final _lastNameController =
      TextEditingController(text: widget.existing.telegramLastName ?? '');
  late final _usernameController =
      TextEditingController(text: widget.existing.telegramUsername ?? '');
  late final _phoneController =
      TextEditingController(text: widget.existing.phoneNumber);

  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _firstNameController.dispose();
    _lastNameController.dispose();
    _usernameController.dispose();
    _phoneController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _saving = true;
      _error = null;
    });

    try {
      await ApiClient.instance.updateTgAccount(widget.existing.id, {
        'telegramFirstName': _firstNameController.text.trim(),
        'telegramLastName': _lastNameController.text.trim(),
        'telegramUsername': _usernameController.text.trim(),
        'phoneNumber': _phoneController.text.trim(),
      });
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: Form(
        key: _formKey,
        autovalidateMode: AutovalidateMode.onUserInteraction,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('Tg Account — tahrirlash',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              const SizedBox(height: 16),
              InputDecorator(
                decoration: const InputDecoration(
                    labelText: 'Chat ID', prefixIcon: Icon(Icons.tag_rounded)),
                child: Text('${widget.existing.telegramChatId}'),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _firstNameController,
                decoration: const InputDecoration(
                    labelText: 'Ism', prefixIcon: Icon(Icons.badge_outlined)),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _lastNameController,
                decoration: const InputDecoration(
                    labelText: 'Familiya',
                    prefixIcon: Icon(Icons.badge_outlined)),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _usernameController,
                decoration: const InputDecoration(
                    labelText: 'Telegram username',
                    prefixIcon: Icon(Icons.alternate_email_rounded)),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _phoneController,
                decoration: const InputDecoration(
                    labelText: 'Telefon raqami',
                    prefixIcon: Icon(Icons.phone_rounded)),
                keyboardType: TextInputType.phone,
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? 'Telefon raqami kiritilishi shart.'
                    : null,
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!,
                    style: const TextStyle(
                        color: Colors.red, fontWeight: FontWeight.w600)),
              ],
              const SizedBox(height: 20),
              FilledButton(
                onPressed: _saving ? null : _save,
                style: FilledButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 16)),
                child: _saving
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2))
                    : const Text('Saqlash'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
