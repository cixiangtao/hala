/** Accent choices supported by the workbench, in display order. */
export const themeAccents = ['default', 'blue', 'violet', 'teal', 'amber', 'rose'] as const

/** A palette applied to interactive elements in either appearance. */
export type ThemeAccent = (typeof themeAccents)[number]
