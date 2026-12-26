// The Indonesian guide's live demos: the English guide's scenes (../scenes.js), played on the same
// builder, which is in English only, so nothing in a scene is renamed: only the path is one folder
// further up. Check both guides with  node _ref/guide-check.mjs cable-designer-simulator
import * as EN from '../scenes.js';
import { indonesian } from '../../../guide-id.js';

export const { TOOL, SCENES } = indonesian(EN, { paths: { '../builder/': '../../builder/' }, tool: { lang: 'en' } });
