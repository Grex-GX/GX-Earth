# GX Earth Mobile

# GX EARTH - RESPONSIVE MOBILE DESIGN

I want to extend the existing GX EARTH application with a complete mobile-responsive experience.

IMPORTANT: Do NOT create a new project or regenerate the application from scratch.

The current desktop version already has two screens:
1. Landing screen: rotating 3D Earth, GX EARTH logo, title "EXPLORE EARTH" and ENTER button.
2. Exploration screen: enlarged 3D Earth, Planet Earth information, Surface Scan indicator and Exit Orbit button.

Preserve the existing desktop design and functionality. Your task is to adapt the existing application for mobile devices.

## 1. Overall visual identity

Maintain the current GX EARTH visual identity:
- Black and deep navy backgrounds.
- Electric blue and neon cyan accents.
- White futuristic typography.
- Orbitron-style headings.
- Inter-style interface text.
- Holographic details and subtle glowing effects.

The mobile version must look like the same product, not a simplified or unrelated design.

## 2. Mobile landing screen

Design a portrait-oriented experience.

Layout:
- GX EARTH logo near the top.
- Small subtitle: PLANETARY EXPLORATION SYSTEM.
- Central 3D Earth, maintaining its existing rotation and visual quality.
- Title: EXPLORE EARTH.
- Subtitle: One planet. Infinite perspective.
- ENTER SYSTEM button near the bottom.
- Subtle technical interface details.

The Earth must remain the main visual attraction.

Avoid overlapping text and the 3D planet.

## 3. Mobile exploration screen

Adapt the existing desktop exploration interface to a portrait layout.

Requirements:
- Compact GX EARTH logo at the top.
- Small system status indicator.
- Large central 3D Earth.
- Planet Earth information in a compact overlay.
- Surface Scan indicator redesigned for narrow screens.
- Exit Orbit control accessible near the bottom.
- Minimal floating interface elements.

The Earth must fit naturally within the mobile viewport without important elements being unnecessarily cropped.

## 4. Mobile interactions

Implement:
- One-finger drag to rotate the Earth.
- Two-finger pinch to zoom in and out.
- Smooth touch interactions.
- Accessible buttons with appropriate touch target sizes.
- Prevent accidental page scrolling while interacting with the 3D scene.

Do not implement camera-based hand tracking in this task. That will be developed separately.

## 5. Responsive breakpoints

Use responsive layouts rather than creating duplicate applications.

Consider:
- Desktop: 1024px and above.
- Mobile: below 768px.

Adapt typography, spacing, planetary scale and interface positioning for each viewport.

## 6. Technical requirements

- Preserve the existing React and TypeScript architecture.
- Reuse the existing 3D Earth component.
- Do not create a second Earth rendering engine.
- Maintain the existing desktop layout.
- Use responsive CSS and appropriate component layouts.
- Optimize the 3D scene for mobile GPUs.
- Avoid unnecessary dependencies.

## 7. Implementation instructions

Before making changes:
1. Inspect the existing project structure.
2. Identify the current landing and exploration screen components.
3. Identify the existing Earth rendering component.
4. Understand how navigation between both screens works.
5. Identify which elements need responsive adaptations.

Then implement the mobile experience.

IMPORTANT:
- Do not replace the existing desktop version.
- Do not remove existing animations.
- Do not change the visual identity.
- Do not rebuild existing working functionality.
- Do not introduce the Solar System.
- Do not add authentication or backend services.

## 8. Final testing

Verify both screens at:
- 1440 × 900 desktop.
- 390 × 844 mobile.

The desktop version must remain visually consistent with the existing design.

The final result should feel like a premium futuristic planetary exploration application on both desktop and mobile.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/48fe4cd4-c6fa-4587-bece-3d7bdec46509).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
