import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

/*
 * Look: ink and highlighter, like a printed page of feedback someone has marked up.
 * - `brand` (ultramarine ink) is for actions, links, and focus.
 * - `marker` (highlighter yellow) is for emphasis only. It never carries a sentiment.
 * - `sentiment.*` is reserved for sentiment, so a color always means the same thing.
 */

const pair = (light: string, dark: string) => ({ value: { _light: light, _dark: dark } });

const config = defineConfig({
  globalCss: {
    html: { colorPalette: 'brand', bg: 'bg', colorScheme: 'light' },
    'html.dark': { colorScheme: 'dark' },
    body: { minHeight: '100dvh', fontFamily: 'body' },
    '::selection': { bg: 'marker.300', color: 'ink.950' },
    'h1, h2, h3': { textWrap: 'balance' },
    '*, *::before, *::after': {
      _motionReduce: {
        animationDuration: '0.01ms !important',
        animationIterationCount: '1 !important',
        transitionDuration: '0.01ms !important',
        scrollBehavior: 'auto !important',
      },
    },
  },
  theme: {
    tokens: {
      fonts: {
        heading: { value: "'Bricolage Grotesque Variable', 'Avenir Next', system-ui, sans-serif" },
        body: { value: "'Instrument Sans Variable', 'Helvetica Neue', system-ui, sans-serif" },
      },
      colors: {
        brand: {
          50: { value: '#eef3ff' },
          100: { value: '#dbe5ff' },
          200: { value: '#bdd0ff' },
          300: { value: '#91b0ff' },
          400: { value: '#6b8ffc' },
          500: { value: '#3a60f2' },
          600: { value: '#2443d8' },
          700: { value: '#1c34ae' },
          800: { value: '#1b2f89' },
          900: { value: '#1b2c6d' },
          950: { value: '#121b45' },
        },
        marker: {
          50: { value: '#fffbe6' },
          100: { value: '#fff4b8' },
          200: { value: '#ffea80' },
          300: { value: '#ffdf4d' },
          400: { value: '#f7cc1d' },
          500: { value: '#d9a908' },
          600: { value: '#a87c05' },
          700: { value: '#7d5a08' },
          800: { value: '#5c420b' },
          900: { value: '#423009' },
          950: { value: '#2a1e05' },
        },
        ink: {
          50: { value: '#f6f7fb' },
          100: { value: '#eceef6' },
          200: { value: '#d8dcea' },
          300: { value: '#b9bfd4' },
          400: { value: '#8c94b2' },
          500: { value: '#6a7293' },
          600: { value: '#515977' },
          700: { value: '#3a4260' },
          800: { value: '#232b49' },
          900: { value: '#161c35' },
          950: { value: '#0d1124' },
        },
      },
    },
    semanticTokens: {
      colors: {
        bg: {
          DEFAULT: pair('{colors.ink.50}', '{colors.ink.950}'),
          subtle: pair('{colors.ink.100}', '#12172d'),
          muted: pair('#e4e7f1', '#1c2340'),
          emphasized: pair('{colors.ink.200}', '{colors.ink.800}'),
          panel: pair('{colors.white}', '{colors.ink.900}'),
        },
        fg: {
          DEFAULT: pair('{colors.ink.900}', '#eceffa'),
          muted: pair('{colors.ink.600}', '#a9b1cb'),
          subtle: pair('#626a8a', '#8f98b6'),
          error: pair('#b3261e', '#ff9d90'),
        },
        border: {
          DEFAULT: pair('{colors.ink.200}', '#2a3252'),
          muted: pair('{colors.ink.100}', '{colors.ink.800}'),
          emphasized: pair('{colors.ink.300}', '{colors.ink.700}'),
          /** Edges of inputs, which need 3:1 contrast to be visible as controls. */
          control: pair('#7f87a6', '#6a7293'),
          error: pair('#c4352c', '#f0796c'),
        },
        brand: {
          solid: pair('{colors.brand.600}', '{colors.brand.500}'),
          contrast: pair('{colors.white}', '{colors.white}'),
          fg: pair('{colors.brand.700}', '{colors.brand.300}'),
          muted: pair('{colors.brand.100}', '{colors.brand.900}'),
          subtle: pair('{colors.brand.50}', '{colors.brand.950}'),
          emphasized: pair('{colors.brand.200}', '{colors.brand.800}'),
          border: pair('{colors.brand.300}', '{colors.brand.700}'),
          focusRing: pair('{colors.brand.500}', '{colors.brand.400}'),
        },
        marker: {
          solid: pair('{colors.marker.300}', '{colors.marker.300}'),
          contrast: pair('{colors.ink.950}', '{colors.ink.950}'),
          fg: pair('{colors.marker.700}', '{colors.marker.300}'),
          muted: pair('{colors.marker.100}', '{colors.marker.900}'),
          subtle: pair('{colors.marker.50}', '{colors.marker.950}'),
          emphasized: pair('{colors.marker.200}', '{colors.marker.800}'),
          border: pair('{colors.marker.400}', '{colors.marker.700}'),
          focusRing: pair('{colors.marker.600}', '{colors.marker.400}'),
        },
        // For each: `fg` on `subtle` is for badges and text, `solid` is for charts and icons.
        sentiment: {
          positive: {
            fg: pair('#0b6349', '#74dfb8'),
            subtle: pair('#dbf4ea', '#0f3328'),
            border: pair('#8fd3bb', '#1f6b52'),
            solid: pair('#12815f', '#2fae83'),
          },
          neutral: {
            fg: pair('#464d66', '#c3c9dc'),
            subtle: pair('#e7e9f1', '#282f48'),
            border: pair('#b9bfd4', '#4a5373'),
            solid: pair('#6b7390', '#8f98b5'),
          },
          negative: {
            fg: pair('#9c2d17', '#ff9f89'),
            subtle: pair('#fde7e1', '#401b13'),
            border: pair('#f2ac9b', '#84392a'),
            solid: pair('#c9432a', '#e5684d'),
          },
        },
      },
    },
    recipes: {
      input: {
        variants: { variant: { outline: { bg: 'bg.panel', borderColor: 'border.control' } } },
      },
      textarea: {
        variants: { variant: { outline: { bg: 'bg.panel', borderColor: 'border.control' } } },
      },
    },
    slotRecipes: {
      // Chakra's green.solid gives white text too little contrast, and the faded description less.
      toast: {
        slots: ['root', 'title', 'description', 'indicator', 'actionTrigger', 'closeTrigger'],
        base: {
          root: { '&[data-type=success]': { bg: 'green.700', color: 'white' } },
          description: { opacity: '1' },
        },
      },
      nativeSelect: {
        slots: ['root', 'field', 'indicator'],
        variants: {
          variant: { outline: { field: { bg: 'bg.panel', borderColor: 'border.control' } } },
        },
      },
    },
  },
});

export const system = createSystem(defaultConfig, config);
