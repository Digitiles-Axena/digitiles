# DigiTiles — Figma Import Kit

## What this package contains
- 31 editable SVG UI screens (27 desktop boards/screens + 4 mobile screens).
- A reference-led design system using the supplied DigiTiles screenshots.
- Developer handoff notes and critical user-flow rules.
- The separate Excel master inventory should be kept alongside this kit.

## Import into Figma
1. Extract this ZIP.
2. Open your Figma file.
3. Create pages named `Public & Customer`, `Partner Workspace`, `Professional Workspace`, `Protected Admin`, `Mobile`, and `Design System`.
4. Drag SVG files from `SVG_Screens` onto the appropriate Figma page, or use File → Place image and select an SVG.
5. Each SVG imports as vector artwork. Ungroup the imported vector groups as needed to edit individual text, shapes and controls.
6. Use the screen names as frame names. Add native Figma Auto Layout/components during developer/design-team refinement.

## Important limitation
This package is not a native `.fig` file and does not create native Figma Auto Layout, component variants or prototype connections automatically. SVG layers are editable after import, but complex screen structures may need ungrouping and rebuilding as native components. A Figma editor should convert repeated controls into native components and wire the interactions.

## Reference design direction
- Warm off-white page background
- White cards with subtle neutral borders
- Dark navy text
- Burnt-orange primary action
- Teal verification/success accents
- Bengali-first, compact typography
- Responsive desktop and mobile layouts

## Critical access rules
- Partner and Professional workspaces are private, role-specific environments; do not expose their dashboards in ordinary public navigation.
- Admin Console is a separate protected environment, never visible to ordinary users.
- An account starts with its registered/approved role. Additional roles require a separate role-extension application, profile completion and required verification.
- After login, route using backend account data. If one approved role exists, open it directly. If multiple approved roles exist, use a backend-designated default workspace and show a switcher only among approved/active roles.
- Pending, rejected or suspended roles are not accessible.
- Backend authorization is authoritative; frontend visibility is not an authorization mechanism.

## AR and AI staging
AR/AI pages are included as design targets. They must show permission, unsupported-device, loading, no-surface, error and fallback states. Do not imply working AI/AR services until the relevant integrations are implemented.

## Coverage note
The SVGs are a visual starter set for the main flows and environments. The Excel inventory is the master coverage checklist for all screen variants, forms, overlays, empty/loading/error states and responsive behaviors. The design team should map every inventory ID to a Figma frame or explicitly mark it as a state/component variant.
