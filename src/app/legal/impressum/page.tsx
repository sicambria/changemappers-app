import { permanentRedirect } from 'next/navigation';

/**
 * The Impressum was removed (owner decision 2026-12-03): operator identity and contact are
 * stated in the Terms (section 1) and the Privacy Policy (section 1). The path stays as a
 * permanent redirect so old links keep working.
 */
export default function ImpressumRedirectPage(): never {
  permanentRedirect('/legal/terms');
}
