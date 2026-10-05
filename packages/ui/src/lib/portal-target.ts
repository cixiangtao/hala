import { createContext } from 'react'

/** Scopes floating surfaces to the theme. An omitted target inherits the nearest Base UI portal. */
export const PortalTarget = createContext<HTMLElement | null | undefined>(undefined)
