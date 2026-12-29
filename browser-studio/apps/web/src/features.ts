/**
 * Every page of the app. A feature is one folder in features/ with an index.tsx. To add one: make the folder and list it here.
 * To remove one: delete both. Features never import each other; what they share lives in kit/ and in packages/.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
export interface PageProps { path: string[]; query: URLSearchParams }
export interface Feature { id: string; name: string; about: string; /** `site`: header and footer. `app`: header only. `full`: the page draws everything. */ frame: 'site' | 'app' | 'full'; hidden?: boolean; page: LazyExoticComponent<ComponentType<PageProps>> }
type Load = () => Promise<{ default: ComponentType<PageProps> }>;
const f = (id: string, name: string, about: string, frame: Feature['frame'], load: Load, more: Partial<Feature> = {}): Feature => ({ id, name, about, frame, page: lazy(load), ...more });
export const FEATURES: Feature[] = [
  f('home', 'Home', 'Start here', 'site', () => import('./features/home/index.tsx'), { hidden: true }),
  f('profile', 'Profile', 'Your local name, library and recent projects', 'site', () => import('./features/profile/index.tsx')),
  f('image', 'Image', 'Pictures from words and other pictures', 'app', () => import('./features/image/index.tsx')),
  f('video', 'Video', 'Create, edit and recreate clips', 'app', () => import('./features/video/index.tsx')),
  f('audio', 'Audio', 'Speech, voice change, sounds and music', 'app', () => import('./features/audio/index.tsx')),
  f('studios', 'Studios', 'Guided studios for films, ads and posts', 'site', () => import('./features/studios/index.tsx')),
  f('cinema', 'Cinema Studio', 'Direct a film shot by shot', 'full', () => import('./features/cinema/index.tsx')),
  f('motion-design', 'Motion Design', 'Animate titles, charts and logos in your browser', 'app', () => import('./features/motion-design/index.tsx')),
  f('storyboard', 'Storyboard Generator', 'Turn a script into up to eight shots and an animatic', 'app', () => import('./features/storyboard/index.tsx')),
  f('motion', 'Camera Moves', 'Move a real camera through a photo, on your computer', 'app', () => import('./features/motion/index.tsx')),
  f('effects', 'Effects', 'One photo in, one effect clip out', 'site', () => import('./features/effects/index.tsx')),
  f('apps', 'Apps', 'Small tools that do one thing', 'app', () => import('./features/apps/index.tsx')),
  f('character', 'Elements', 'People, places and things that stay the same', 'site', () => import('./features/character/index.tsx')),
  f('influencer', 'AI Influencer', 'Design a persona or animate an authorized portrait', 'app', () => import('./features/influencer/index.tsx')),
  f('reframe', 'Reframe', 'Crop, reposition and resize a clip or still for another screen', 'app', () => import('./features/reframe/index.tsx')),
  f('editor', 'Editing Room', 'Cut clips, add sound and titles, export', 'app', () => import('./features/editor/index.tsx')),
  f('katana', 'Match cuts', 'Follow the timing of a reference video with your own pictures', 'app', () => import('./features/katana/index.tsx')),
  f('canvas', 'Canvas', 'Connect models like building blocks', 'app', () => import('./features/canvas/index.tsx')),
  f('image-to-3d', '3D Studio', 'Create, inspect and animate models for export', 'app', () => import('./features/model3d/index.tsx')),
  f('playable', 'Playables', 'Build an interactive app or game and package it for sharing', 'app', () => import('./features/playable/index.tsx')),
  f('plugins', 'Host plugins', 'Move editable work between the studio and your creative tools', 'app', () => import('./features/plugins/index.tsx')),
  f('team', 'Team workspace', 'Manage access, usage and billing', 'app', () => import('./features/team/index.tsx')),
  f('agent', 'Agent', 'Say what you want and it does the steps', 'app', () => import('./features/agent/index.tsx')),
  f('upscale', 'Upscale', 'Bigger and sharper pictures', 'site', () => import('./features/upscale/index.tsx')),
  f('image-editing', 'Edit image', 'Brush, remove and inpaint just one area', 'site', () => import('./features/image-editing/index.tsx')),
  f('layers', 'Layers', 'Select objects to lift into layers or erase', 'site', () => import('./features/layers/index.tsx')),
  f('moodboard', 'Moodboards', 'Collect pictures and take their colours', 'site', () => import('./features/moodboard/index.tsx')),
  f('arena', 'Arena', 'Compare two models without knowing which is which', 'site', () => import('./features/arena/index.tsx')),
  f('mcp', 'MCP', 'Use generation tools from your AI assistant', 'site', () => import('./features/mcp/index.tsx')),
  f('gpu', 'GPU', 'Inspect local hardware and model files, or use a Colab notebook', 'site', () => import('./features/gpu/index.tsx')),
  f('community', 'Community', 'Explore film examples, shots and your projects', 'full', () => import('./features/community/index.tsx')),
  f('contests', 'Contests', 'Host a private contest and judge entries', 'site', () => import('./features/contests/index.tsx')),
  f('learn', 'Learn', 'Short lessons you can try right away', 'site', () => import('./features/learn/index.tsx')),
  f('pricing', 'Team rooms', 'Start a shared Canvas or Cinema session', 'site', () => import('./features/pricing/index.tsx'), { hidden: true }),
  f('library', 'Library', 'Everything you made', 'site', () => import('./features/library/index.tsx')),
  f('rates', 'Models and rates', 'Compare prices and estimate the cost of a project', 'site', () => import('./features/rates/index.tsx')),
  f('sources', 'Sources', 'Your keys and your own computer', 'site', () => import('./features/sources/index.tsx')),
  f('languages', 'Languages', 'Choose a language and text direction', 'site', () => import('./features/languages/index.tsx')),
  f('ideas', 'Starting points', 'Original picture, clip and editing briefs', 'app', () => import('./features/ideas/index.tsx'), {hidden:true}),
  f('todo', 'Studio tools', 'Setup and compatibility', 'site', () => import('./features/todo/index.tsx')),
];
export const featureById = (id: string) => FEATURES.find((x) => x.id === id);
