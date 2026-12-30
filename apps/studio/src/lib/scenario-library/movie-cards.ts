/**
 * Adaptive Cards drawn as the scenario library's movies draw them: the welcome card and the result card of a run, in the player's
 * ac-* markup (the classes its style block knows), so a promoted skill's cards look exactly like a library skill's. It draws the
 * elements Copilot cards use (text and rich text, column sets, containers, icons, badges, tables, fact sets, progress bars, images
 * and actions) and leaves anything else out. Every word is escaped, and a picture is drawn only from a data URL, so the movie never
 * loads anything from the network.
 */

type El = Record<string, unknown>;

/** Text escaped for HTML: the markup characters only, as the library's movies write it. */
export const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Text escaped for an attribute value in double quotes. */
export const attr = (s: unknown) => esc(s).replace(/"/g, '&quot;');

/** The gap above an element for each spacing, in pixels; with a separator the gap is split around the line. */
const SPACING: Record<string, number> = { none: 0, small: 4, default: 8, medium: 12, large: 20, extralarge: 28, padding: 16 };
const SEPARATED: Record<string, number> = { none: 0, small: 4, default: 8, medium: 8, large: 12, extralarge: 16, padding: 12 };
/** The colours of the card's named colours. */
const COLOUR: Record<string, string> = { accent: '#0f6cbd', good: '#107c10', attention: '#c50f1f', warning: '#bc4b09', default: '#242424', dark: '#242424', light: '#ffffff' };
/** Badge colours by style: tinted (background, text, border) and filled (background and border; the text is white). */
const TINT: Record<string, [string, string, string]> = {
  default: ['#f5f5f5', '#424242', '#d1d1d1'], informative: ['#f5f5f5', '#424242', '#d1d1d1'], subtle: ['#f5f5f5', '#424242', '#d1d1d1'],
  accent: ['#ebf3fc', '#115ea3', '#b4d6fa'], good: ['#f1faf1', '#0e700e', '#9fd89f'], attention: ['#fdf3f4', '#b10e1c', '#eeacb2'],
  warning: ['#fff9f5', '#bc4b09', '#fdcfb4'],
};
const FILLED: Record<string, string> = { default: '#616161', informative: '#616161', subtle: '#616161', accent: '#0f6cbd', good: '#107c10', attention: '#c50f1f', warning: '#bc4b09' };
/** Icon sizes in pixels. */
const ICON_PX: Record<string, number> = { xxsmall: 12, xsmall: 16, small: 20, standard: 24, medium: 24, large: 32, xlarge: 40, xxlarge: 48 };

/** The Fluent icons (16 px, regular) the library's cards draw, by name; a name it does not know is drawn as Info, as the library draws it. */
export const ICONS: Record<string, string> = {
  ErrorCircle: 'M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1Zm0 1a6 6 0 1 0 0 12A6 6 0 0 0 8 2Zm0 2.5a.5.5 0 0 1 .5.5v3.5a.5.5 0 0 1-1 0V5a.5.5 0 0 1 .5-.5Zm0 7a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5Z',
  Warning: 'M7.13 2.5a1 1 0 0 1 1.74 0l5.5 9.75A1 1 0 0 1 13.5 13.75h-11a1 1 0 0 1-.87-1.5l5.5-9.75ZM8 6a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 1 0v-3A.5.5 0 0 0 8 6Zm0 5.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z',
  CheckmarkCircle: 'M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1Zm0 1a6 6 0 1 0 0 12A6 6 0 0 0 8 2Zm2.65 3.65a.5.5 0 0 1 .7.7l-4 4a.5.5 0 0 1-.7 0l-2-2a.5.5 0 1 1 .7-.7L7 8.29l3.65-3.64Z',
  Info: 'M8 7a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-1 0v-3A.5.5 0 0 1 8 7Zm0-1.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM1 8a7 7 0 1 1 14 0A7 7 0 0 1 1 8Zm7-6a6 6 0 1 0 0 12A6 6 0 0 0 8 2Z',
  Person: 'M8 8.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0-1a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm-4.5 2A1.5 1.5 0 0 0 2 11v.5c0 1.9 2 3.5 6 3.5s6-1.6 6-3.5V11a1.5 1.5 0 0 0-1.5-1.5h-9Zm0 1h9c.3 0 .5.2.5.5v.5c0 1.1-1.4 2.5-5 2.5S3 12.6 3 11.5V11c0-.3.2-.5.5-.5Z',
  Book: 'M4 1.5h8.5c.28 0 .5.22.5.5v10a.5.5 0 0 1-.5.5H4.5a.5.5 0 0 0 0 1h8a.5.5 0 0 1 0 1h-8A1.5 1.5 0 0 1 3 13V3a1.5 1.5 0 0 1 1-1.5Zm.5 1a.5.5 0 0 0-.5.5v8.59c.16-.06.33-.09.5-.09H12v-9H4.5Z',
  Link: 'M6.5 4.5a.5.5 0 0 1 0 1H5a2.5 2.5 0 0 0 0 5h1.5a.5.5 0 0 1 0 1H5a3.5 3.5 0 0 1 0-7h1.5Zm4.5 0a3.5 3.5 0 0 1 0 7H9.5a.5.5 0 0 1 0-1H11a2.5 2.5 0 0 0 0-5H9.5a.5.5 0 0 1 0-1H11Zm-5.5 3h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1 0-1Z',
  Calendar: 'M4.5 2h7A2.5 2.5 0 0 1 14 4.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 2 11.5v-7A2.5 2.5 0 0 1 4.5 2ZM3 6v5.5c0 .83.67 1.5 1.5 1.5h7c.83 0 1.5-.67 1.5-1.5V6H3Zm1.5-3C3.67 3 3 3.67 3 4.5V5h10v-.5c0-.83-.67-1.5-1.5-1.5h-7Z',
  DocumentEdit: 'M4.5 1h4.8L13 4.7v3.05a.5.5 0 0 1-1 0V5.5H9.5A1.5 1.5 0 0 1 8 4V2H4.5a.5.5 0 0 0-.5.5v11c0 .28.22.5.5.5h3a.5.5 0 0 1 0 1h-3A1.5 1.5 0 0 1 3 13.5v-11A1.5 1.5 0 0 1 4.5 1ZM9 2.4V4c0 .28.22.5.5.5h1.6L9 2.4ZM13.1 8.6a1.36 1.36 0 0 1 1.92 1.92l-3.6 3.6c-.15.15-.33.25-.53.3l-1.27.32a.5.5 0 0 1-.6-.6l.31-1.28c.05-.2.16-.38.3-.52l3.47-3.74Zm1.21.7a.36.36 0 0 0-.5 0l-3.46 3.73-.11.44.44-.11 3.63-3.56a.36.36 0 0 0 0-.5Z',
  ShieldCheckmark: 'M8 1.1 13.5 3v4.6c0 3.06-1.85 5.42-5.33 6.86a.5.5 0 0 1-.34 0C4.35 13.02 2.5 10.66 2.5 7.6V3L8 1.1Zm0 1.06L3.5 3.72V7.6c0 2.53 1.47 4.5 4.5 5.85 3.03-1.35 4.5-3.32 4.5-5.85V3.72L8 2.16Zm2.35 3.99a.5.5 0 0 1 0 .7L7.6 9.6a.5.5 0 0 1-.7 0L5.65 8.35a.5.5 0 1 1 .7-.7l.9.89 2.4-2.39a.5.5 0 0 1 .7 0Z',
  DataBarVertical: 'M7.5 2h1A1.5 1.5 0 0 1 10 3.5v9A1.5 1.5 0 0 1 8.5 14h-1A1.5 1.5 0 0 1 6 12.5v-9A1.5 1.5 0 0 1 7.5 2Zm0 1a.5.5 0 0 0-.5.5v9c0 .28.22.5.5.5h1a.5.5 0 0 0 .5-.5v-9a.5.5 0 0 0-.5-.5h-1Zm5 3h1A1.5 1.5 0 0 1 15 7.5v5a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 12.5 6Zm0 1a.5.5 0 0 0-.5.5v5c0 .28.22.5.5.5h1a.5.5 0 0 0 .5-.5v-5a.5.5 0 0 0-.5-.5h-1Zm-10 2h1A1.5 1.5 0 0 1 5 10.5v2A1.5 1.5 0 0 1 3.5 14h-1A1.5 1.5 0 0 1 1 12.5v-2A1.5 1.5 0 0 1 2.5 9Zm0 1a.5.5 0 0 0-.5.5v2c0 .28.22.5.5.5h1a.5.5 0 0 0 .5-.5v-2a.5.5 0 0 0-.5-.5h-1Z',
  People: 'M5.5 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm0-1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm6 1.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0-1a1 1 0 1 1 0-2 1 1 0 0 1 0 2ZM1 10.5C1 9.67 1.67 9 2.5 9h6c.83 0 1.5.67 1.5 1.5V11c0 1.6-1.5 3-4.5 3S1 12.6 1 11v-.5Zm1.5-.5a.5.5 0 0 0-.5.5v.5c0 .9 1 2 3.5 2S9 11.9 9 11v-.5a.5.5 0 0 0-.5-.5h-6Zm8.6 3.9c2.3-.1 3.9-1.2 3.9-2.9v-.5c0-.83-.67-1.5-1.5-1.5h-2.3c.22.29.38.63.45 1h1.85c.28 0 .5.22.5.5v.5c0 1-1 1.8-2.75 1.9-.04.35-.1.69-.15 1Z',
  Mail: 'M2.5 3h11A1.5 1.5 0 0 1 15 4.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 11.5v-7A1.5 1.5 0 0 1 2.5 3ZM2 5.2v6.3c0 .28.22.5.5.5h11a.5.5 0 0 0 .5-.5V5.2L8.24 8.43a.5.5 0 0 1-.48 0L2 5.2ZM2.06 4.1 8 7.43l5.94-3.33A.5.5 0 0 0 13.5 4h-11a.5.5 0 0 0-.44.1Z',
  DataTrending: 'M10 4.5h3.5a.5.5 0 0 1 .5.5v3.5a.5.5 0 0 1-1 0V6.21L9.35 9.85a.5.5 0 0 1-.7 0L6.5 7.71l-3.65 3.64a.5.5 0 0 1-.7-.7l4-4a.5.5 0 0 1 .7 0L9 8.79l3.29-3.29H10a.5.5 0 0 1 0-1Z',
  DocumentSearch: 'M4.5 1h4.8L13 4.7v3.05a.5.5 0 0 1-1 0V5.5H9.5A1.5 1.5 0 0 1 8 4V2H4.5a.5.5 0 0 0-.5.5v11c0 .28.22.5.5.5h3a.5.5 0 0 1 0 1h-3A1.5 1.5 0 0 1 3 13.5v-11A1.5 1.5 0 0 1 4.5 1ZM9 2.4V4c0 .28.22.5.5.5h1.6L9 2.4ZM11 9a2.5 2.5 0 0 1 2.05 3.93l1.3 1.32a.5.5 0 0 1-.7.7l-1.32-1.3A2.5 2.5 0 1 1 11 9Zm0 1a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  TaskListLtr: 'M5.35 2.65a.5.5 0 0 1 0 .7l-1.5 1.5a.5.5 0 0 1-.7 0l-.75-.75a.5.5 0 1 1 .7-.7l.4.39 1.15-1.14a.5.5 0 0 1 .7 0ZM7.5 3.5h6a.5.5 0 0 1 0 1h-6a.5.5 0 0 1 0-1Zm-2.15 3.15a.5.5 0 0 1 0 .7l-1.5 1.5a.5.5 0 0 1-.7 0l-.75-.75a.5.5 0 1 1 .7-.7l.4.39 1.15-1.14a.5.5 0 0 1 .7 0ZM7.5 7.5h6a.5.5 0 0 1 0 1h-6a.5.5 0 0 1 0-1Zm-4 3h1a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1a1 1 0 0 1 1-1Zm0 1v1h1v-1h-1Zm4 0h6a.5.5 0 0 1 0 1h-6a.5.5 0 0 1 0-1Z',
  CheckboxChecked: 'M4.5 2h7A2.5 2.5 0 0 1 14 4.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 2 11.5v-7A2.5 2.5 0 0 1 4.5 2Zm0 1C3.67 3 3 3.67 3 4.5v7c0 .83.67 1.5 1.5 1.5h7c.83 0 1.5-.67 1.5-1.5v-7c0-.83-.67-1.5-1.5-1.5h-7Zm6.35 2.65a.5.5 0 0 1 0 .7l-3.5 3.5a.5.5 0 0 1-.7 0l-1.5-1.5a.5.5 0 1 1 .7-.7L7 8.79l3.15-3.14a.5.5 0 0 1 .7 0Z',
  CommentMultiple: 'M8 1.5a6.5 6.5 0 1 1-2.98 12.28l-2.4.68a.6.6 0 0 1-.74-.74l.68-2.4A6.5 6.5 0 0 1 8 1.5Zm0 1a5.5 5.5 0 0 0-4.75 8.27l.07.14-.6 2.12 2.13-.6.14.07A5.5 5.5 0 1 0 8 2.5Z',
  BookOpen: 'M4 1.5h8.5c.28 0 .5.22.5.5v10a.5.5 0 0 1-.5.5H4.5a.5.5 0 0 0 0 1h8a.5.5 0 0 1 0 1h-8A1.5 1.5 0 0 1 3 13V3a1.5 1.5 0 0 1 1-1.5Zm.5 1a.5.5 0 0 0-.5.5v8.59c.16-.06.33-.09.5-.09H12v-9H4.5Z',
  QuestionCircle: 'M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1Zm0 1a6 6 0 1 0 0 12A6 6 0 0 0 8 2Zm0 8.75a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5ZM8 4c1.24 0 2.25.93 2.25 2.15 0 .86-.45 1.35-1.04 1.8-.43.33-.71.56-.71 1.05a.5.5 0 0 1-1 0c0-1 .66-1.48 1.1-1.84.39-.3.65-.53.65-1.01C9.25 5.5 8.72 5 8 5s-1.25.5-1.25 1.15a.5.5 0 0 1-1 0C5.75 4.93 6.76 4 8 4Z',
  Table: 'M3.5 2h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-9A1.5 1.5 0 0 1 3.5 2ZM3 6v2.5h4V6H3Zm5 0v2.5h5V6H8ZM3 9.5v3c0 .28.22.5.5.5H7V9.5H3Zm5 0V13h4.5a.5.5 0 0 0 .5-.5v-3H8ZM3.5 3a.5.5 0 0 0-.5.5V5h10V3.5a.5.5 0 0 0-.5-.5h-9Z',
  Ribbon: 'M8 1a4.5 4.5 0 0 1 3 7.85v5.65a.5.5 0 0 1-.78.42L8 13.43l-2.22 1.49A.5.5 0 0 1 5 14.5V8.85A4.5 4.5 0 0 1 8 1Zm2 8.48A4.48 4.48 0 0 1 8 10a4.48 4.48 0 0 1-2-.52v4.09l1.72-1.15a.5.5 0 0 1 .56 0L10 13.57V9.48ZM8 2a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  Flag: 'M3 2.5c0-.28.22-.5.5-.5h9a.5.5 0 0 1 .4.8L10.63 6l2.27 3.2a.5.5 0 0 1-.4.8H4v3.5a.5.5 0 0 1-1 0v-11ZM4 9h7.53L9.6 6.29a.5.5 0 0 1 0-.58L11.53 3H4v6Z',
  Money: 'M2.5 4h11A1.5 1.5 0 0 1 15 5.5v5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 10.5v-5A1.5 1.5 0 0 1 2.5 4Zm0 1a.5.5 0 0 0-.5.5V6a1 1 0 0 0 1-1h-.5ZM4 5a2 2 0 0 1-2 2v2a2 2 0 0 1 2 2h8a2 2 0 0 1 2-2V7a2 2 0 0 1-2-2H4Zm9 0a1 1 0 0 0 1 1v-.5a.5.5 0 0 0-.5-.5H13Zm1 5a1 1 0 0 0-1 1h.5a.5.5 0 0 0 .5-.5V10ZM3 11a1 1 0 0 0-1-1v.5c0 .28.22.5.5.5H3Zm5-5.25a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5Zm0 1a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z',
  Settings: 'M8 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Zm0 1a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm-.93-5.4h1.86l.37 1.84 1.12.47 1.57-1.04 1.32 1.32-1.04 1.57.47 1.12 1.84.37v1.86l-1.84.37-.47 1.12 1.04 1.57-1.32 1.32-1.57-1.04-1.12.47-.37 1.84H7.07l-.37-1.84-1.12-.47-1.57 1.04-1.32-1.32 1.04-1.57-.47-1.12-1.84-.37V7.07l1.84-.37.47-1.12-1.04-1.57 1.32-1.32 1.57 1.04 1.12-.47.37-1.84Z',
  FolderSearch: 'M2.5 3h3.38c.4 0 .78.16 1.06.44L8.12 4.6H13.5A1.5 1.5 0 0 1 15 6.1v5.4a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 11.5v-7A1.5 1.5 0 0 1 2.5 3Zm0 1a.5.5 0 0 0-.5.5V6h4.38L5.94 5.56A1.5 1.5 0 0 1 5.88 4H2.5ZM2 7v4.5c0 .28.22.5.5.5h11a.5.5 0 0 0 .5-.5V6.1a.5.5 0 0 0-.5-.5H7.7l-.88.96A1.5 1.5 0 0 1 5.7 7H2Z',
  CalendarLtr: 'M4.5 2h7A2.5 2.5 0 0 1 14 4.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 2 11.5v-7A2.5 2.5 0 0 1 4.5 2ZM3 6v5.5c0 .83.67 1.5 1.5 1.5h7c.83 0 1.5-.67 1.5-1.5V6H3Zm1.5-3C3.67 3 3 3.67 3 4.5V5h10v-.5c0-.83-.67-1.5-1.5-1.5h-7Z',
  Search: 'M6.75 1.5a5.25 5.25 0 0 1 4.1 8.53l3.51 3.51a.5.5 0 0 1-.7.71l-3.52-3.5A5.25 5.25 0 1 1 6.75 1.5Zm0 1a4.25 4.25 0 1 0 0 8.5 4.25 4.25 0 0 0 0-8.5Z',
  Alert: 'M8 1.5a4.5 4.5 0 0 1 4.5 4.5v2.59l.93 1.85A1 1 0 0 1 12.54 12H10a2 2 0 0 1-4 0H3.46a1 1 0 0 1-.9-1.45l.94-1.86V6A4.5 4.5 0 0 1 8 1.5ZM7 12a1 1 0 0 0 2 0H7Zm1-9.5A3.5 3.5 0 0 0 4.5 6v2.82l-1.04 2.18h9.08L11.5 8.82V6A3.5 3.5 0 0 0 8 2.5Z',
  History: 'M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1Zm0 1a6 6 0 1 0 0 12A6 6 0 0 0 8 2Zm-.5 2a.5.5 0 0 1 1 0v3.5H11a.5.5 0 0 1 0 1H8a.5.5 0 0 1-.5-.5V4Z',
  LockClosed: 'M8 1.5A2.5 2.5 0 0 1 10.5 4v1.5H11A1.5 1.5 0 0 1 12.5 7v5.5A1.5 1.5 0 0 1 11 14H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5h.5V4A2.5 2.5 0 0 1 8 1.5Zm3 5H5a.5.5 0 0 0-.5.5v5.5c0 .28.22.5.5.5h6a.5.5 0 0 0 .5-.5V7a.5.5 0 0 0-.5-.5ZM8 8.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2Zm0-6A1.5 1.5 0 0 0 6.5 4v1.5h3V4A1.5 1.5 0 0 0 8 2.5Z',
  ArrowSync: 'M8 2.5a5.5 5.5 0 0 1 5.4 4.5h.1a.5.5 0 0 1 .35.85l-1.5 1.5a.5.5 0 0 1-.7 0l-1.5-1.5A.5.5 0 0 1 10.5 7h1.87A4.5 4.5 0 0 0 4.1 5.75a.5.5 0 1 1-.86-.5A5.5 5.5 0 0 1 8 2.5ZM3.85 6.65l1.5 1.5A.5.5 0 0 1 5 9H3.63a4.5 4.5 0 0 0 8.27 1.25.5.5 0 1 1 .86.5A5.5 5.5 0 0 1 2.6 9h-.1a.5.5 0 0 1-.35-.85l1.5-1.5a.5.5 0 0 1 .7 0Z',
  DocumentFolder: 'M4.5 1h4.8L13 4.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-11A1.5 1.5 0 0 1 4.5 1Zm0 1a.5.5 0 0 0-.5.5v11c0 .28.22.5.5.5h7a.5.5 0 0 0 .5-.5V5.5H9.5A1.5 1.5 0 0 1 8 4V2H4.5ZM9 2.4V4c0 .28.22.5.5.5h1.6L9 2.4Z',
};

const low = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');
/** A card's size, weight or colour name as the classes spell it ("large" is sz-Large). */
const named = (v: unknown, fallback: string) => {
  const s = typeof v === 'string' && v.trim() ? v.trim() : fallback;
  const fixed: Record<string, string> = { extralarge: 'ExtraLarge', bolder: 'Bolder', lighter: 'Lighter' };
  return fixed[s.toLowerCase()] ?? s[0].toUpperCase() + s.slice(1).toLowerCase();
};
const list = (v: unknown): El[] => (Array.isArray(v) ? v.filter((x): x is El => !!x && typeof x === 'object') : []);

/** The style an element starts with: the gap above it (none for the first in its container) and its separator line. */
function gap(el: El, first: boolean): string {
  if (first) return '';
  const sp = low(el.spacing) || 'default';
  if (el.separator === true) {
    const px = SEPARATED[sp] ?? 8;
    return `margin-top:${px}px;padding-top:${px}px;border-top:1px solid #e0e0e0;`;
  }
  const px = SPACING[sp] ?? 8;
  return px ? `margin-top:${px}px;` : '';
}

/** TextBlock text: escaped, with **bold** and _italic_ as Copilot draws them. */
function inline(text: unknown): string {
  return esc(text).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|\s)_([^_]+)_(?=\s|$|[.,;:!?])/g, '$1<i>$2</i>');
}

function textBlock(el: El, first: boolean): string {
  const color = low(el.color);
  const cls = `ac-tb sz-${named(el.size, 'Default')} wt-${named(el.weight, 'Default')}${el.isSubtle === true ? ' subtle' : ''}${color ? ` c-${named(el.color, '')}` : ''}${low(el.fontType) === 'monospace' ? ' ac-mono' : ''}`;
  const align = low(el.horizontalAlignment);
  const style = `${gap(el, first)}${align === 'center' || align === 'right' ? `text-align:${align};` : ''}`;
  return `<div class="${cls}" style="${style}">${inline(el.text)}</div>`;
}

function richText(el: El, first: boolean): string {
  const runs = list(el.inlines).map((r) => {
    if (r.type && r.type !== 'TextRun') return '';
    const color = low(r.color);
    const cls = ['ac-run', `sz-${named(r.size, 'Default')}`, `wt-${named(r.weight, 'Default')}`];
    if (r.isSubtle === true) cls.push('subtle');
    if (color) cls.push(`c-${named(r.color, '')}`);
    if (r.italic === true) cls.push('ac-i');
    if (r.strikethrough === true) cls.push('ac-s');
    if (r.underline === true) cls.push('ac-u');
    if (r.highlight === true) cls.push('ac-hl');
    if (low(r.fontType) === 'monospace') cls.push('ac-mono');
    return `<span class="${cls.join(' ')}">${esc(r.text)}</span>`;
  }).join('');
  return `<div class="ac-rtb" style="${gap(el, first)}">${runs}</div>`;
}

function icon(el: El, first: boolean): string {
  const px = ICON_PX[low(el.size) || 'standard'] ?? 24;
  const path = ICONS[String(el.name ?? '')] ?? ICONS.Info;
  const fill = COLOUR[low(el.color) || 'default'] ?? COLOUR.default;
  return `<div class="ac-icon" style="${gap(el, first)}"><svg width="${px}" height="${px}" viewBox="0 0 16 16" fill="${fill}"><path d="${path}"/></svg></div>`;
}

function badge(el: El, first: boolean): string {
  const style = low(el.style) || 'default';
  const filled = low(el.appearance) === 'filled';
  const text = String(el.text ?? '');
  const shape = low(el.shape);
  const cls = ['ac-badge'];
  if (shape === 'rounded') cls.push('rnd');
  if (shape === 'circular') cls.push('circ');
  if (shape === 'circular' && [...text].length === 1) cls.push('one');
  if (low(el.size) === 'large' || low(el.size) === 'extralarge') cls.push('lg');
  const [bg, fg, border] = filled ? [FILLED[style] ?? FILLED.default, '#fff', FILLED[style] ?? FILLED.default] : TINT[style] ?? TINT.default;
  const iconName = typeof el.icon === 'string' && ICONS[el.icon] ? `<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="${ICONS[el.icon]}"/></svg>` : '';
  return `<div style="${gap(el, first)}"><span class="${cls.join(' ')}" style="background:${bg};color:${fg};border:1px solid ${border};">${iconName}${esc(text)}</span></div>`;
}

function columnSet(el: El, first: boolean): string {
  const cols = list(el.columns).map((c, i) => {
    const cls = ['ac-col'];
    if (c.showBorder === true) cls.push('bordered');
    if (c.roundedCorners === true) cls.push('rounded');
    if (low(c.style) && low(c.style) !== 'default') cls.push(`st-${low(c.style)}`);
    const w = c.width;
    let style = typeof w === 'number' || (typeof w === 'string' && /^\d+(\.\d+)?$/.test(w)) ? `flex:${Number(w)} 1 0;min-width:0;`
      : typeof w === 'string' && /^\d+(\.\d+)?px$/i.test(w) ? `flex:0 0 ${w.toLowerCase()};`
        : low(w) === 'auto' ? 'flex:0 0 auto;' : 'flex:1 1 0;min-width:0;';
    if (i > 0 && low(c.spacing) !== 'none') style += `margin-left:${low(c.spacing) === 'small' ? 4 : 8}px;`;
    const va = low(c.verticalContentAlignment);
    if (va === 'center') style += 'justify-content:center;';
    else if (va === 'bottom') style += 'justify-content:flex-end;';
    return `<div class="${cls.join(' ')}" style="${style}">${items(c.items)}</div>`;
  }).join('');
  return `<div class="ac-cs" style="${gap(el, first)}">${cols}</div>`;
}

function container(el: El, first: boolean): string {
  const cls = ['ac-ctr'];
  if (el.showBorder === true) cls.push('bordered');
  if (el.roundedCorners === true) cls.push('rounded');
  const st = low(el.style);
  if (st && st !== 'default') cls.push(`st-${st}`, 'padded');
  return `<div class="${cls.join(' ')}" style="${gap(el, first)}">${items(el.items)}</div>`;
}

function table(el: El, first: boolean): string {
  const cols = list(el.columns);
  const weight = (c: El) => (typeof c.width === 'number' ? c.width : typeof c.width === 'string' && /^\d+(\.\d+)?$/.test(c.width) ? Number(c.width) : low(c.width) === 'auto' ? 0 : 1);
  const autos = cols.filter((c) => low(c.width) === 'auto').length;
  const total = cols.reduce((s, c) => s + weight(c), 0) || 1;
  const share = autos ? 78 : 100;
  const colgroup = cols.length ? `<colgroup>${cols.map((c) => {
    if (low(c.width) === 'auto') return '<col style="width:1%">';
    if (typeof c.width === 'string' && /^\d+(\.\d+)?px$/i.test(c.width)) return `<col style="width:${c.width.toLowerCase()}">`;
    return `<col style="width:${((weight(c) / total) * share).toFixed(1)}%">`;
  }).join('')}</colgroup>` : '';
  const head = el.firstRowAsHeaders === true;
  const rows = list(el.rows).map((r, ri) => `<tr>${list(r.cells).map((cell, ci) => {
    const col = cols[ci] ?? {};
    const cls: string[] = [];
    if (low(col.width) === 'auto') cls.push('auto');
    const ha = low(cell.horizontalContentAlignment) || low(col.horizontalCellContentAlignment) || low(el.horizontalCellContentAlignment);
    if (ha === 'right' || ha === 'center') cls.push(`ha-${ha}`);
    const st = low(cell.style);
    if (st && st !== 'default') cls.push(`st-${st}`);
    const tag = head && ri === 0 ? 'th' : 'td';
    return `<${tag}${cls.length ? ` class="${cls.join(' ')}"` : ''}>${items(cell.items)}</${tag}>`;
  }).join('')}</tr>`).join('');
  const cls = ['ac-table'];
  if (el.showGridLines === false) cls.push('nogrid');
  if (low(el.gridStyle) === 'accent') cls.push('accent');
  return `<table class="${cls.join(' ')}" style="${gap(el, first)}">${colgroup}${rows}</table>`;
}

function factSet(el: El, first: boolean): string {
  const facts = list(el.facts).map((f) => `<div class="ac-ft">${esc(f.title)}</div><div class="ac-fv">${inline(f.value)}</div>`).join('');
  return `<div class="ac-factset" style="${gap(el, first)}">${facts}</div>`;
}

function progressBar(el: El, first: boolean): string {
  const max = Number(el.max ?? 100) || 100;
  const pct = Math.max(0, Math.min(100, (Number(el.value ?? 0) / max) * 100));
  const color = low(el.color);
  return `<div class="ac-pb" style="${gap(el, first)}"><div class="ac-pbf${color && color !== 'accent' && color !== 'default' ? ` c-${named(el.color, '')}` : ''}" style="width:${pct.toFixed(1)}%"></div></div>`;
}

function image(el: El, first: boolean): string {
  const url = typeof el.url === 'string' ? el.url : '';
  const w = typeof el.width === 'string' && /^\d+px$/.test(el.width) ? `width:${el.width};` : '';
  if (!/^data:image\/(png|jpeg|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(url)) return `<div class="ac-img ac-ph" style="${gap(el, first)}"></div>`;
  return `<div style="${gap(el, first)}"><img class="ac-img" style="${w}" src="${attr(url)}" alt="${attr(el.altText)}"></div>`;
}

function actions(acts: El[], gapStyle: string): string {
  const buttons = acts.map((a, i) => `<span class="ac-btn${i === 0 || low(a.style) === 'positive' ? ' pri' : ''}">${esc(a.title)}</span>`).join('');
  return buttons ? `<div class="ac-actions" style="${gapStyle}">${buttons}</div>` : '';
}

function element(el: El, first: boolean): string {
  if (el.isVisible === false) return '';
  switch (el.type) {
    case 'TextBlock': return textBlock(el, first);
    case 'RichTextBlock': return richText(el, first);
    case 'ColumnSet': return columnSet(el, first);
    case 'Container': return container(el, first);
    case 'Icon': return icon(el, first);
    case 'Badge': return badge(el, first);
    case 'Table': return table(el, first);
    case 'FactSet': return factSet(el, first);
    case 'ProgressBar': return progressBar(el, first);
    case 'Image': return image(el, first);
    case 'ActionSet': return actions(list(el.actions), gap(el, first));
    default: return '';
  }
}

function items(v: unknown): string {
  let out = '', first = true;
  for (const el of list(v)) {
    const html = element(el, first);
    if (html) { out += html; first = false; }
  }
  return out;
}

/** An Adaptive Card in the player's markup: its body, then its actions as buttons that do nothing. */
export function renderCard(card: Record<string, unknown>): string {
  const body = items(card.body);
  return `<div class="ac-card ">${body}${actions(list(card.actions), body ? 'margin-top:12px;' : '')}</div>`;
}
