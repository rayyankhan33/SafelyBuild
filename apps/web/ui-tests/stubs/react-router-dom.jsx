// Minimal stand-in for react-router-dom, used only when the real package is not installed. Supports what the app uses.
import React, { createContext, useContext, useEffect, useState } from 'react';
const Loc = createContext(null);
const Params = createContext({});
export function MemoryRouter({ initialEntries = ['/'], children }) {
  const [loc, setLoc] = useState(initialEntries[0]);
  return <Loc.Provider value={{ loc, setLoc }}>{children}</Loc.Provider>;
}
export const BrowserRouter = MemoryRouter;
function match(pattern, path) {
  if (pattern === '*') return {};
  const pp = pattern.split('/').filter(Boolean); const cp = path.split('?')[0].split('/').filter(Boolean);
  const params = {};
  for (let i = 0; i < pp.length; i++) {
    if (pp[i] === '*') return params;
    if (cp[i] === undefined) return null;
    if (pp[i][0] === ':') params[pp[i].slice(1)] = cp[i]; else if (pp[i] !== cp[i]) return null;
  }
  return cp.length === pp.length ? params : null;
}
export function Routes({ children }) {
  const { loc } = useContext(Loc);
  for (const el of React.Children.toArray(children)) {
    const p = match(el.props.path, loc);
    if (p) return <Params.Provider value={p}>{el.props.element}</Params.Provider>;
  }
  return null;
}
export const Route = () => null;
export function Link({ to, children, ...rest }) {
  const { setLoc } = useContext(Loc);
  return <a href={to} {...rest} onClick={(e) => { e.preventDefault(); setLoc(to); }}>{children}</a>;
}
export function Navigate({ to }) {
  const { setLoc } = useContext(Loc);
  useEffect(() => { setLoc(to); }, [to]);
  return null;
}
export const useNavigate = () => { const { setLoc } = useContext(Loc); return (to) => setLoc(to); };
export const useParams = () => useContext(Params);
export function NavLink({ to, end, className, children, ...rest }) {
  const { loc, setLoc } = useContext(Loc);
  const isActive = end ? loc === to : loc.startsWith(to);
  const cls = typeof className === 'function' ? className({ isActive }) : className;
  return <a href={to} className={cls} aria-current={isActive ? 'page' : undefined} {...rest} onClick={(e) => { e.preventDefault(); setLoc(to); }}>{children}</a>;
}
