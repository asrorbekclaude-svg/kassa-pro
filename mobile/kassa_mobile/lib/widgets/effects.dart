import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import '../theme.dart';

/// Shared "glass + gradient" building blocks. Every screen pulls its modern
/// look from here instead of re-inlining blur/animation boilerplate, so the
/// whole app moves (and can be retuned) as one system.

// ---------------------------------------------------------------------------
// Backdrop
// ---------------------------------------------------------------------------

/// Soft mint/teal gradient with a few large blurred color blobs behind every
/// page. Added once per route by [GlassPageTransitionsBuilder], so screens
/// themselves only need a transparent Scaffold (the theme's default).
class AppBackdrop extends StatelessWidget {
  const AppBackdrop({super.key});

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final base = dark ? AppColors.backdropDark : AppColors.backdropLight;
    final blobs = dark ? AppColors.blobsDark : AppColors.blobsLight;
    return RepaintBoundary(
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            colors: base,
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
        ),
        child: LayoutBuilder(builder: (context, c) {
          final w = c.maxWidth.isFinite ? c.maxWidth : 400.0;
          final h = c.maxHeight.isFinite ? c.maxHeight : 800.0;
          return Stack(
            children: [
              _blob(blobs[0], w * 0.95, left: -w * 0.35, top: -w * 0.35),
              _blob(blobs[1], w * 0.8, right: -w * 0.35, top: h * 0.28),
              _blob(blobs[2], w * 0.9, left: -w * 0.3, bottom: -w * 0.3),
            ],
          );
        }),
      ),
    );
  }

  Widget _blob(Color color, double size,
      {double? left, double? top, double? right, double? bottom}) {
    return Positioned(
      left: left,
      top: top,
      right: right,
      bottom: bottom,
      child: IgnorePointer(
        child: Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(
              colors: [color, color.withValues(alpha: 0)],
            ),
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Page transitions
// ---------------------------------------------------------------------------

/// Fade + short slide + slight zoom for every pushed page, with the
/// [AppBackdrop] painted *inside* the transition - pages are transparent, so
/// the incoming page must bring its own background or the outgoing page
/// would show through it mid-animation.
class GlassPageTransitionsBuilder extends PageTransitionsBuilder {
  const GlassPageTransitionsBuilder();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    final page = Stack(
      fit: StackFit.expand,
      children: [const AppBackdrop(), child],
    );
    final curved = CurvedAnimation(
      parent: animation,
      curve: Curves.easeOutCubic,
      reverseCurve: Curves.easeInCubic,
    );
    final outgoing =
        CurvedAnimation(parent: secondaryAnimation, curve: Curves.easeOutCubic);
    return FadeTransition(
      opacity: curved,
      child: SlideTransition(
        position: Tween<Offset>(begin: const Offset(0.08, 0), end: Offset.zero)
            .animate(curved),
        child: ScaleTransition(
          scale: Tween<double>(begin: 0.97, end: 1).animate(curved),
          child: SlideTransition(
            position:
                Tween<Offset>(begin: Offset.zero, end: const Offset(-0.05, 0))
                    .animate(outgoing),
            child: page,
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Glass surface
// ---------------------------------------------------------------------------

/// Translucent "frosted" panel. [blur] turns on a real backdrop blur -
/// reserve it for a few large surfaces (nav bar, hero), since a blur on every
/// list row is expensive; without it the translucent fill over the soft
/// backdrop already reads as glass.
class GlassContainer extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry? padding;
  final double radius;
  final bool blur;
  final bool shadow;

  const GlassContainer({
    super.key,
    required this.child,
    this.padding,
    this.radius = 22,
    this.blur = false,
    this.shadow = true,
  });

  @override
  Widget build(BuildContext context) {
    final decoration = glassDecoration(context, radius: radius, shadow: shadow);
    Widget content = Container(
      padding: padding,
      decoration: decoration,
      child: child,
    );
    if (blur) {
      content = ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        child: BackdropFilter(
          filter: ui.ImageFilter.blur(sigmaX: 18, sigmaY: 18),
          child: content,
        ),
      );
      if (shadow) {
        // ClipRRect would cut the shadow off - paint it on an outer box.
        content = DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(radius),
            boxShadow: decoration.boxShadow,
          ),
          child: content,
        );
      }
    }
    return content;
  }
}

BoxDecoration glassDecoration(BuildContext context,
    {double radius = 22, bool shadow = true}) {
  final dark = Theme.of(context).brightness == Brightness.dark;
  return BoxDecoration(
    color: dark ? AppColors.glassFillDark : AppColors.glassFillLight,
    borderRadius: BorderRadius.circular(radius),
    border: Border.all(
      color: dark ? AppColors.glassBorderDark : AppColors.glassBorderLight,
      width: 1,
    ),
    boxShadow: shadow
        ? [
            BoxShadow(
              color: dark
                  ? Colors.black.withValues(alpha: 0.28)
                  : const Color(0xFF0F766E).withValues(alpha: 0.08),
              blurRadius: 24,
              offset: const Offset(0, 10),
            ),
          ]
        : null,
  );
}

// ---------------------------------------------------------------------------
// Press feedback
// ---------------------------------------------------------------------------

/// Shrinks slightly while pressed and fires a light haptic on tap. Uses the
/// tap recognizer's down/cancel (not raw pointer events), so starting a
/// scroll on top of it cancels the press instead of leaving it shrunk.
class Pressable extends StatefulWidget {
  final Widget child;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final double pressedScale;

  const Pressable({
    super.key,
    required this.child,
    this.onTap,
    this.onLongPress,
    this.pressedScale = 0.96,
  });

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _pressed = false;

  void _set(bool value) {
    if (_pressed != value && mounted) setState(() => _pressed = value);
  }

  @override
  Widget build(BuildContext context) {
    final enabled = widget.onTap != null || widget.onLongPress != null;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: enabled ? (_) => _set(true) : null,
      onTapCancel: enabled ? () => _set(false) : null,
      onTapUp: enabled ? (_) => _set(false) : null,
      onTap: widget.onTap == null
          ? null
          : () {
              HapticFeedback.lightImpact();
              widget.onTap!();
            },
      onLongPress: widget.onLongPress == null
          ? null
          : () {
              HapticFeedback.mediumImpact();
              widget.onLongPress!();
            },
      child: AnimatedScale(
        scale: _pressed ? widget.pressedScale : 1,
        duration: const Duration(milliseconds: 140),
        curve: Curves.easeOutCubic,
        child: widget.child,
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Entrance animation
// ---------------------------------------------------------------------------

/// Fades + slides its child up into place. Items built in the same frame
/// (a list's first screenful) are staggered automatically, so callers don't
/// have to thread an index through; rows that scroll into view later just
/// pop in on their own with a tiny delay.
class FadeSlideIn extends StatefulWidget {
  final Widget child;
  final double offsetY;
  const FadeSlideIn({super.key, required this.child, this.offsetY = 22});

  @override
  State<FadeSlideIn> createState() => _FadeSlideInState();
}

class _FadeSlideInState extends State<FadeSlideIn>
    with SingleTickerProviderStateMixin {
  static int _frameOrder = 0;
  static bool _resetScheduled = false;

  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 460),
  );
  late final Animation<double> _curve =
      CurvedAnimation(parent: _controller, curve: Curves.easeOutCubic);
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    final order = _frameOrder++;
    if (!_resetScheduled) {
      _resetScheduled = true;
      SchedulerBinding.instance.addPostFrameCallback((_) {
        _frameOrder = 0;
        _resetScheduled = false;
      });
    }
    final delay = Duration(milliseconds: 45 * (order > 10 ? 10 : order));
    if (delay == Duration.zero) {
      _controller.forward();
    } else {
      _timer = Timer(delay, () {
        if (mounted) _controller.forward();
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _curve,
      child: widget.child,
      builder: (context, child) => Opacity(
        opacity: _curve.value,
        child: Transform.translate(
          offset: Offset(0, widget.offsetY * (1 - _curve.value)),
          child: child,
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Counting numbers
// ---------------------------------------------------------------------------

/// Counts up from 0 (and later from the previous value) to [value], rendering
/// each frame through [format] so the number keeps the app's own formatting.
/// A null [value] (e.g. "Kurs yo'q") is shown as-is via [format] with no
/// animation.
class AnimatedAmount extends StatelessWidget {
  final double? value;
  final String Function(double? value) format;
  final TextStyle? style;
  final Duration duration;
  final TextAlign? textAlign;
  final int? maxLines;

  const AnimatedAmount({
    super.key,
    required this.value,
    required this.format,
    this.style,
    this.duration = const Duration(milliseconds: 1100),
    this.textAlign,
    this.maxLines = 1,
  });

  @override
  Widget build(BuildContext context) {
    if (value == null) {
      return Text(format(null),
          style: style, textAlign: textAlign, maxLines: maxLines);
    }
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: value),
      duration: duration,
      curve: Curves.easeOutExpo,
      builder: (context, v, _) => Text(
        format(v),
        style: style,
        textAlign: textAlign,
        maxLines: maxLines,
        overflow: TextOverflow.ellipsis,
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Skeleton loading
// ---------------------------------------------------------------------------

/// Sweeping highlight over its (grey placeholder) child.
class Shimmer extends StatefulWidget {
  final Widget child;
  const Shimmer({super.key, required this.child});

  @override
  State<Shimmer> createState() => _ShimmerState();
}

class _ShimmerState extends State<Shimmer> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1300),
  )..repeat();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final baseColor = dark ? const Color(0xFF233A3E) : const Color(0xFFDDEFEA);
    final highlight = dark ? const Color(0xFF34565B) : const Color(0xFFF7FFFC);
    return AnimatedBuilder(
      animation: _controller,
      child: widget.child,
      builder: (context, child) {
        final t = _controller.value * 3 - 1; // -1 .. 2
        return ShaderMask(
          blendMode: BlendMode.srcATop,
          shaderCallback: (rect) => LinearGradient(
            colors: [baseColor, highlight, baseColor],
            stops: const [0.35, 0.5, 0.65],
            begin: Alignment(-1 + t, -0.3),
            end: Alignment(1 + t, 0.3),
          ).createShader(rect),
          child: child,
        );
      },
    );
  }
}

class SkeletonBox extends StatelessWidget {
  final double? width;
  final double height;
  final double radius;
  const SkeletonBox(
      {super.key, this.width, required this.height, this.radius = 10});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(radius),
      ),
    );
  }
}

/// Generic list placeholder (icon circle + two text lines + amount) used in
/// place of a bare spinner while a screen's data loads.
class SkeletonList extends StatelessWidget {
  final int rows;
  const SkeletonList({super.key, this.rows = 6});

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      child: Shimmer(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var i = 0; i < rows; i++)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Row(
                  children: [
                    const SkeletonBox(width: 40, height: 40, radius: 20),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SkeletonBox(width: i.isEven ? 170 : 130, height: 13),
                          const SizedBox(height: 8),
                          const SkeletonBox(width: 90, height: 10),
                        ],
                      ),
                    ),
                    const SkeletonBox(width: 70, height: 14),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Navigation tile
// ---------------------------------------------------------------------------

/// The shared "category row" (gradient icon badge, title, optional subtitle,
/// chevron) used by Hujjatlar, Ma'lumotlar, Hisobotlar and Sozlamalar - now
/// on a glass surface with press-scale and entrance animation.
class GlassNavTile extends StatelessWidget {
  final IconData icon;
  final List<Color> gradient;
  final String title;
  final String? subtitle;
  final VoidCallback onTap;

  const GlassNavTile({
    super.key,
    required this.icon,
    required this.gradient,
    required this.title,
    this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    // Align loosens tight parent constraints (e.g. a tile placed directly in
    // a tab body) so the row keeps its natural height instead of stretching
    // into a screen-sized frame.
    return Align(
      alignment: Alignment.topCenter,
      heightFactor: 1,
      child: FadeSlideIn(
        child: Pressable(
          onTap: onTap,
          child: GlassContainer(
            radius: 20,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            child: Row(
              children: [
                GradientIconBadge(icon: icon, gradient: gradient),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title,
                          style: const TextStyle(
                              fontWeight: FontWeight.w700, fontSize: 15.5)),
                      if (subtitle != null && subtitle!.isNotEmpty) ...[
                        const SizedBox(height: 3),
                        Text(subtitle!,
                            style: TextStyle(
                                fontSize: 12.5,
                                color: colorScheme.onSurfaceVariant)),
                      ],
                    ],
                  ),
                ),
                Container(
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(
                    color: gradient.first.withValues(alpha: 0.12),
                    shape: BoxShape.circle,
                  ),
                  child: Icon(Icons.chevron_right_rounded,
                      size: 20, color: gradient.first),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Several compact rows inside ONE glass panel, separated by hairlines
/// (iOS-settings style) - far less scrolling than one floating card per
/// item when a screen lists many destinations.
class GlassGroup extends StatelessWidget {
  final List<Widget> children;
  final String? title;
  const GlassGroup({super.key, required this.children, this.title});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final rows = <Widget>[];
    for (var i = 0; i < children.length; i++) {
      if (i > 0) {
        rows.add(Divider(
            height: 1,
            indent: 72,
            endIndent: 14,
            color: colorScheme.outlineVariant.withValues(alpha: 0.6)));
      }
      rows.add(children[i]);
    }
    return FadeSlideIn(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (title != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(6, 18, 6, 8),
              child: Text(
                title!.toUpperCase(),
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 1,
                  color: colorScheme.onSurfaceVariant,
                ),
              ),
            ),
          GlassContainer(
            radius: 22,
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Column(children: rows),
          ),
        ],
      ),
    );
  }
}

/// One compact row of a [GlassGroup]: gradient icon badge, title, optional
/// one-line subtitle, trailing chevron (or custom [trailing]).
class GroupRow extends StatelessWidget {
  final IconData icon;
  final List<Color> gradient;
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;

  const GroupRow({
    super.key,
    required this.icon,
    required this.gradient,
    required this.title,
    this.subtitle,
    this.trailing,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Pressable(
      onTap: onTap,
      pressedScale: 0.98,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        child: Row(
          children: [
            GradientIconBadge(icon: icon, gradient: gradient, size: 44),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontWeight: FontWeight.w700, fontSize: 15)),
                  if (subtitle != null && subtitle!.isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Text(subtitle!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                            fontSize: 12.5,
                            color: colorScheme.onSurfaceVariant)),
                  ],
                ],
              ),
            ),
            const SizedBox(width: 8),
            trailing ??
                Icon(Icons.chevron_right_rounded,
                    color: colorScheme.onSurfaceVariant.withValues(alpha: 0.6)),
          ],
        ),
      ),
    );
  }
}

/// Brand-gradient extended FAB ("+ Qo'shish") shared by every list screen.
class GradientFab extends StatelessWidget {
  final VoidCallback onPressed;
  final String label;
  const GradientFab(
      {super.key, required this.onPressed, this.label = "Qo'shish"});

  @override
  Widget build(BuildContext context) {
    return Pressable(
      onTap: onPressed,
      pressedScale: 0.92,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
        decoration: BoxDecoration(
          gradient: const LinearGradient(
              colors: AppColors.heroGradient,
              begin: Alignment.topLeft,
              end: Alignment.bottomRight),
          borderRadius: BorderRadius.circular(30),
          boxShadow: [
            BoxShadow(
                color: AppColors.heroGradient.last.withValues(alpha: 0.4),
                blurRadius: 16,
                offset: const Offset(0, 6)),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.add_rounded, color: Colors.white),
            const SizedBox(width: 8),
            Text(label,
                style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.bold,
                    fontSize: 15)),
          ],
        ),
      ),
    );
  }
}

/// Glass search field with a clear button - shared by list screens.
class GlassSearchField extends StatelessWidget {
  final TextEditingController controller;
  final String hint;
  final ValueChanged<String> onChanged;
  final bool autofocus;
  const GlassSearchField(
      {super.key,
      required this.controller,
      required this.hint,
      required this.onChanged,
      this.autofocus = false});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return GlassContainer(
      radius: 18,
      shadow: false,
      child: TextField(
        controller: controller,
        onChanged: onChanged,
        autofocus: autofocus,
        textInputAction: TextInputAction.search,
        decoration: InputDecoration(
          hintText: hint,
          filled: false,
          border: InputBorder.none,
          contentPadding:
              const EdgeInsets.symmetric(horizontal: 4, vertical: 14),
          prefixIcon:
              Icon(Icons.search_rounded, color: colorScheme.onSurfaceVariant),
          suffixIcon: ValueListenableBuilder<TextEditingValue>(
            valueListenable: controller,
            builder: (context, value, _) => value.text.isEmpty
                ? const SizedBox.shrink()
                : IconButton(
                    icon: const Icon(Icons.close_rounded),
                    onPressed: () {
                      controller.clear();
                      onChanged('');
                    },
                  ),
          ),
        ),
      ),
    );
  }
}

/// Rounded gradient square holding a white icon, with a soft colored glow.
class GradientIconBadge extends StatelessWidget {
  final IconData icon;
  final List<Color> gradient;
  final double size;
  const GradientIconBadge(
      {super.key, required this.icon, required this.gradient, this.size = 48});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: gradient,
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(size * 0.32),
        boxShadow: [
          BoxShadow(
            color: gradient.last.withValues(alpha: 0.35),
            blurRadius: 12,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Icon(icon, color: Colors.white, size: size * 0.46),
    );
  }
}
