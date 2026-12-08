// Shared by the app shell and the pages inside it.
import { createContext, useContext } from 'react';

export const ROLE_NAME = { admin: 'Administrator', engineer: 'Site engineer', investor: 'Investor' };

/** `slot` is the sidebar element a project page fills with its own sections; null outside the app shell. */
export const ShellContext = createContext(null);
export const useShell = () => useContext(ShellContext);
