import { Link as RouterLink, type LinkProps } from 'react-router';

/** A link that plays the page transition. Use this one everywhere. */
export const Link = (props: LinkProps) => <RouterLink viewTransition {...props} />;
