import 'package:flutter/material.dart';

/// Shows [builder] in a modal bottom sheet with the shared chrome every
/// add/edit form in the app uses: rounded top corners and a drag handle,
/// instead of each form sheet repeating that boilerplate.
Future<T?> showAppFormSheet<T>(BuildContext context, WidgetBuilder builder) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Theme.of(context).colorScheme.surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (context) => Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const SizedBox(height: 10),
        Container(
          width: 40,
          height: 4,
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.outlineVariant,
            borderRadius: BorderRadius.circular(999),
          ),
        ),
        Align(
          alignment: Alignment.topRight,
          child: IconButton(
            icon: const Icon(Icons.close_rounded),
            tooltip: 'Yopish',
            onPressed: () => Navigator.of(context).maybePop(),
          ),
        ),
        Flexible(child: builder(context)),
      ],
    ),
  );
}
