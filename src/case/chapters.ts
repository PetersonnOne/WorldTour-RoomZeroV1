import { CHAPTER, PROFILES, STOPS } from './tour-content.ts';
import { CITY_STORIES, CONTACT_LINES } from './london-content.ts';
import { PARIS_CONTACTS, PARIS_PROFILES, PARIS_STOPS, PARIS_STORIES } from './paris-content.ts';
import { LONDON_RECONSTRUCTION, PARIS_RECONSTRUCTION } from './case-core.ts';
import { CAIRO_CONTACTS, CAIRO_PROFILES, CAIRO_RECONSTRUCTION, CAIRO_STOPS, CAIRO_STORIES } from './cairo-content.ts';

export const CHAPTERS = {
  london: {
    ...CHAPTER,
    fiction: 'The route and case records are fictional. City facts have separate sources.',
    stops: STOPS,
    profiles: PROFILES,
    stories: CITY_STORIES,
    contacts: CONTACT_LINES,
    routeLabels: ['Arrival', 'Market', 'Waterfront', 'Gate'],
    reconstruction: LONDON_RECONSTRUCTION,
    arrivalMessage: 'Welcome to London. Meet the arrival contact and check the waterfront records.',
    labPrerequisite: 'Collect the arrival record, market log and waterfront account first.',
    mapNodes: ['tour-map-base','tower-bridge'],
  },
  paris: {
    id: 'paris-evening-signal/1',
    city: 'Paris',
    title: 'PARIS / EVENING SIGNAL',
    fiction: 'The miniature combines Paris landmarks. The landing, contacts and signal records are fictional.',
    stops: PARIS_STOPS,
    profiles: PARIS_PROFILES,
    stories: PARIS_STORIES,
    contacts: PARIS_CONTACTS,
    routeLabels: ['Arrival', 'Print stall', 'Landing', 'Gate'],
    reconstruction: PARIS_RECONSTRUCTION,
    arrivalMessage: 'Welcome to Paris. Meet the arrival steward and compare the evening signal records.',
    labPrerequisite: 'Collect the arrival ticket, printer log and landing account first.',
    mapNodes: ['paris-tabletop'],
  },
  cairo: {
    id: 'cairo-nile-lantern/1',
    city: 'Cairo',
    title: 'CAIRO / NILE LANTERN',
    fiction: 'The miniature combines Cairo and Giza landmarks. The lantern landing, people and records are fictional.',
    stops: CAIRO_STOPS,
    profiles: CAIRO_PROFILES,
    stories: CAIRO_STORIES,
    contacts: CAIRO_CONTACTS,
    routeLabels: ['Arrival', 'Letterpress', 'Landing', 'Gate'],
    reconstruction: CAIRO_RECONSTRUCTION,
    arrivalMessage: 'Welcome to Cairo. Meet the ferry clerk and trace the first lantern flash.',
    labPrerequisite: 'Collect the ferry docket, receiver strip and landing account first.',
    mapNodes: ['cairo-tabletop'],
  },
} as const;

export type City = keyof typeof CHAPTERS;
export const CITY_ORDER = ['london','paris','cairo'] as const satisfies readonly City[];

export function nextCity(city: City): City | undefined {
  return CITY_ORDER[CITY_ORDER.indexOf(city) + 1];
}
