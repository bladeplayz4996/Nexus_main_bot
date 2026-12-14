// Fontconfig is read lazily by libvips/librsvg. Bundle the same fonts as the dashboard.
import {fileURLToPath} from 'node:url';
process.env.FONTCONFIG_FILE ||= fileURLToPath(new URL('../../dashboard/interface/public/fonts/card-fonts/fonts.conf',import.meta.url));
