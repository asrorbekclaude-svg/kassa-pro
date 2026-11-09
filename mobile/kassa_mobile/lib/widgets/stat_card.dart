import 'package:flutter/material.dart';

import 'effects.dart';

/// A colorful gradient tile used for the Dashboard balance grid - glowing
/// shadow, decorative light circles and a counting-up amount.
class GradientStatCard extends StatelessWidget {
  final String title;

  /// Raw value, animated by counting up through [formatAmount].
  final double amountValue;
  final String Function(double value) formatAmount;
  final String subtitle;
  final List<Color> gradient;
  final IconData icon;

  const GradientStatCard({
    super.key,
    required this.title,
    required this.amountValue,
    required this.formatAmount,
    required this.subtitle,
    required this.gradient,
    this.icon = Icons.account_balance_wallet_rounded,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        boxShadow: [
          BoxShadow(
              color: gradient.last.withValues(alpha: 0.38),
              blurRadius: 20,
              offset: const Offset(0, 10)),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(24),
        child: Container(
          decoration: BoxDecoration(
            gradient: LinearGradient(
                colors: gradient,
                begin: Alignment.topLeft,
                end: Alignment.bottomRight),
          ),
          child: Stack(
            children: [
              // Decorative light circles - gives the flat gradient depth.
              Positioned(
                right: -30,
                top: -30,
                child: _circle(100, 0.16),
              ),
              Positioned(
                right: 20,
                bottom: -40,
                child: _circle(80, 0.10),
              ),
              Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(7),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.22),
                            borderRadius: BorderRadius.circular(11),
                            border: Border.all(
                                color: Colors.white.withValues(alpha: 0.3)),
                          ),
                          child: Icon(icon, color: Colors.white, size: 16),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            title,
                            style: TextStyle(
                                color: Colors.white.withValues(alpha: 0.95),
                                fontWeight: FontWeight.w700),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerLeft,
                      child: AnimatedAmount(
                        value: amountValue,
                        format: (v) => formatAmount(v ?? 0),
                        style: const TextStyle(
                            fontSize: 21,
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.3,
                            color: Colors.white),
                      ),
                    ),
                    const SizedBox(height: 4),
                    // Valyuta nomi uzun bo'lsa ikkinchi qatorga o'tib, grid
                    // katakchasidan toshib ketardi - bir qatorga cheklanadi.
                    Text(subtitle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.85),
                            fontWeight: FontWeight.w600,
                            fontSize: 12)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _circle(double size, double alpha) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: Colors.white.withValues(alpha: alpha),
        ),
      );
}
