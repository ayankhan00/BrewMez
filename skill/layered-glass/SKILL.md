---
name: layered-glass
description: Apply and review layered glass in BrewMez customer, staff and admin interfaces, including sticky navigation, checkout controls and floating actions.
---

# Layered glass for BrewMez

Use this project adaptation with `skill/liquid-glass-frontend/SKILL.md`. The supplied
file omits its reference and example directories. Use the working examples below
and the existing Vite, React and Tailwind stack. Keep brand tokens and glass rules
in `apps/web/src/styles.css`.

1. **Backdrop.** Use cream, forest green and a restrained apricot highlight. Let
   scrolling menu photography pass behind the sticky controls. Keep the 8px rhythm,
   Fraunces headings and DM Sans labels. Preserve the order of operational data.
2. **Frost.** Apply `glass-surface` to one outer control strip. Add `glass-forest`
   for dark surfaces with light text. See CustomerMenuPage, CartBar, StaffLayout
   and AdminLayout. Check for fixed descendants before adding a filter, which
   creates a containing block. Keep modal overlays outside filtered ancestors.
3. **Inset.** Use `glass-inset` on the active control for a fine highlight over
   a solid selected fill. Never nest backdrop filters. Keep product photos, tickets,
   prices, financial tables and status indicators crisp and opaque.
4. **Interaction.** Preserve visible keyboard focus, 48px touch targets and
   reduced-motion support. Use existing sheet and fade transitions. Avoid animating
   blur or delaying incoming tickets.

Verify on phone, tablet and desktop. Scroll high-contrast content behind the bar,
open menus and sheets, and test keyboard navigation. Check 4.5:1 normal text
contrast, active state visibility, and opaque fallbacks with transparency reduced
or backdrop filters disabled.
