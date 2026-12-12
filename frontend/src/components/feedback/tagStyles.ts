/** Shared by every tag, whether it is a button, a link, or plain text. */
export const TAG_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  minW: '0',
  maxW: 'full',
  minH: '6',
  px: '2',
  borderRadius: 'md',
  borderWidth: '1px',
  borderColor: 'border.emphasized',
  bg: 'bg.panel',
  color: 'fg',
  textStyle: 'xs',
  fontWeight: 'medium',
} as const;

export const TAG_ACTION_STYLE = {
  cursor: 'pointer',
  transition: 'colors',
  focusVisibleRing: 'outside',
  _hover: { bg: 'brand.subtle', color: 'brand.fg', borderColor: 'brand.border' },
} as const;
