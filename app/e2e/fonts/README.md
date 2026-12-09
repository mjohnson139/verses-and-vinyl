# Test font

`LiberationSans-Regular.ttf` is Liberation Sans 2, copyright (c) 2012 Red Hat, Inc., under the SIL Open Font License 1.1.

The visual tests (`../visual.spec.ts`) use this font for all text. Each machine has different system fonts. With one font file from the repo, the screenshots are the same in a cloud session and in CI.

The app does not use this font. Check the real fonts on a device.

`DejaVuSans.ttf` is DejaVu Sans (Bitstream Vera license, public-domain changes). It gives the symbols that Liberation Sans does not have, such as ✕ and ✦. Without it, these symbols show as empty boxes.
