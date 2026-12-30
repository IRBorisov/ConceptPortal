import { Link } from 'react-router';

interface TextURLProps {
  /** Text to display. */
  text: string;

  /** Tooltip for the link. */
  title?: string;

  /** URL to link to. */
  href?: string;

  /** Color of the link. */
  color?: string;

  /** Callback to be called when the link is clicked. */
  onClick?: () => void;
}

/**
 * Displays a text with a clickable link.
 */
export function TextURL({ text, href, title, color = 'text-primary', onClick }: TextURLProps) {
  const design = `cursor-pointer hover:underline focus-outline rounded-sm ${color}`;
  if (href) {
    return (
      <Link className={design} title={title} to={href}>
        {text}
      </Link>
    );
  } else if (onClick) {
    return (
      <button type='button' className={design} title={title} onClick={onClick}>
        {text}
      </button>
    );
  } else {
    return null;
  }
}
