# Workspace interface

Both entry points load the base styles before the workspace and feature styles. The main theme, typography and form controls live in `apps/web/src/style.css`. The header, sidebar, phone drawer and settings layout live in `apps/web/src/shell.css`.

## Navigation

The default sidebar groups shortcuts and keeps Settings visible below the scrolling list. A custom order takes precedence over the groups. At 760 CSS pixels and below, the menu button opens the sidebar over the page. Four configurable shortcuts flank Quick capture in the bottom bar. Editors use that space for their actions. Escape closes the menu and returns focus to its opener.

The schedule on Home uses the existing planner data. It shows up to two events for the selected day, excluding finished events for today. Open the heading for the full day. Dashboard widget choices stay local to the owner. Saved layouts keep their existing order and can add Schedule from Customize dashboard.

## Editors

Disclosure panels leave optional controls mounted so hiding them preserves their values in the current form. A linked task or an existing reminder opens its relevant section automatically. The application’s save, conflict, discard and inactivity rules still apply. Expanding a database field reveals its type, options and ordering controls. New fields open immediately.

## Artwork

The sign-in screens and Home use [dawn.webp](../apps/web/public/dawn.webp), generated with the built-in image generation tool and encoded as WebP. It ships in the offline cache. The public release page still uses the earlier valley asset.

### Generation prompt

Create one very wide cinematic 2.5:1 panoramic landscape illustration, full bleed, no type or graphic design elements. A serene alpine lake at daybreak. Modern Japanese landscape print meets exquisitely crafted editorial travel poster. In the RIGHT two thirds, many layers of misty jagged mountain peaks in periwinkle, powder blue and violet receding into pale peach haze, a perfectly round luminous ivory sun at x=72%, y=40%, a few tiny distant birds and graceful fine horizontal wisps of clouds. On the far right an indigo headland of delicately detailed silhouetted pine trees descends diagonally into the lake. Lake reflects the warm peach light of the sun in fine strokes. Intense deep indigo pine forest at the bottom right. Leave the entire left third extremely light, spacious pearlescent pale lavender blue sky and atmospheric haze with a few faint low foothills. Restrained shapes, fine screenprinted grain, dreamy luminous gradients, intricate forest silhouettes, airy and sophisticated. Strong hierarchy, peaceful and still. No lettering, people, buildings, UI, border, logo or watermarks.
