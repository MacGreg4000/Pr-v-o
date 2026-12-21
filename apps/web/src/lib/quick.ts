/** « /sites?nouveau » ouvre directement la création, puis nettoie l'adresse pour qu'un rechargement ne la rouvre pas. */
export const openedFromHome = () => {
  if (!new URLSearchParams(location.search).has('nouveau')) return null;
  setTimeout(() => history.replaceState(history.state, '', location.pathname));
  return 'new' as const;
};
