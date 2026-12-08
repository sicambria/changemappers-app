import { buildAbsoluteUrl } from '@/lib/site-url';
import { escapeHtml, escapeHtmlAttribute } from '@/lib/html';
import { getActivityPubUsername } from '@/lib/federation/settings';
import sanitizeHtml from 'sanitize-html';

type SocialLinks = Record<string, string>;

interface ActorInput {
  user: {
    id: string;
    name: string;
    displayName: string | null;
    bio: string | null;
    website: string | null;
    socialLinks: SocialLinks | null;
    city: string | null;
    country: string | null;
    profilePhoto: string | null;
    coverImage: string | null;
    createdAt: Date;
  };
  settings: {
    discoverable: boolean;
    showWebsiteInActor: boolean;
    showSocialLinksInActor: boolean;
    showLocationInActor: boolean;
    /** The member's own hide choices; a hidden bio, photo, cover image or location is not federated. */
    publicProfile: { showBio: boolean; showAvatar: boolean; showCoverImage: boolean; showLocation: boolean };
  };
}

interface PostInput {
  post: {
    id: string;
    slug: string;
    content: string | null;
    plainText: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
  actorUserId: string;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

// AUDIT-20261018-008: defense-in-depth at the serialization layer. Callers
// gate via canExposeActivityPubPost, but the note must be safe even if a
// future caller forgets: strip active content/script markup and non-http(s)
// links here so federated HTML can never carry XSS to remote instances.
const NOTE_ALLOWED_TAGS = [
  'p', 'br', 'strong', 'em', 'b', 'i', 'u', 's',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li',
  'a', 'blockquote', 'pre', 'code',
];

const NOTE_ALLOWED_ATTRIBUTES: Record<string, string[]> = {
  a: ['href', 'title'],
};

function sanitizeNoteContent(raw: string): string {
  return sanitizeHtml(raw, {
    allowedTags: NOTE_ALLOWED_TAGS,
    allowedAttributes: NOTE_ALLOWED_ATTRIBUTES,
    transformTags: {
      script: 'remove',
      style: 'remove',
      iframe: 'remove',
      form: 'remove',
      input: 'remove',
      button: 'remove',
      object: 'remove',
      embed: 'remove',
    },
    allowedSchemes: ['http', 'https'],
    allowedSchemesAppliedToAttributes: ['href'],
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    exclusiveFilter: (frame) => frame.tag === 'a' && !isHttpUrl(frame.attribs.href ?? ''),
  });
}

function relMeLink(value: string): string | null {
  if (!isHttpUrl(value)) {
    return null;
  }

  const href = encodeURI(value);
  return `<a href="${escapeHtmlAttribute(href)}" rel="me noopener noreferrer">${escapeHtml(value)}</a>`;
}

function propertyValue(name: string, value: string) {
  return {
    type: 'PropertyValue',
    name,
    value,
  };
}

function buildSocialLinkAttachments(
  socialLinks: SocialLinks,
): Array<{ type: string; name: string; value: string }> {
  const result: Array<{ type: string; name: string; value: string }> = [];
  for (const [platform, value] of Object.entries(socialLinks)) {
    if (!value) continue;
    const socialLink = relMeLink(value);
    if (socialLink) result.push(propertyValue(escapeHtml(platform), socialLink));
  }
  return result;
}

function buildActorAttachments(
  user: ActorInput['user'],
  settings: ActorInput['settings'],
): Array<{ type: string; name: string; value: string }> {
  const attachment: Array<{ type: string; name: string; value: string }> = [];

  if (settings.showWebsiteInActor && user.website) {
    const websiteLink = relMeLink(user.website);
    if (websiteLink) attachment.push(propertyValue('Website', websiteLink));
  }

  if (settings.showSocialLinksInActor && user.socialLinks) {
    attachment.push(...buildSocialLinkAttachments(user.socialLinks));
  }

  if (settings.showLocationInActor && settings.publicProfile.showLocation) {
    const location = [user.city, user.country].filter(Boolean).join(', ');
    if (location) attachment.push(propertyValue('Location', escapeHtml(location)));
  }

  return attachment;
}

/** An Image object for a shown, http(s) picture; undefined when the member hid it or it is not a web URL. */
function actorImage(show: boolean, url: string | null) {
  if (!show || !url || !isHttpUrl(url)) return undefined;
  return { type: 'Image', mediaType: 'image/jpeg', url };
}

export function buildActivityPubActor({ user, settings }: ActorInput) {
  const actorId = buildAbsoluteUrl(`/ap/actors/${user.id}`);
  const profileUrl = buildAbsoluteUrl(`/profile/${user.id}`);
  const username = getActivityPubUsername(user.id);
  const attachment = buildActorAttachments(user, settings);

  return {
    '@context': [
      'https://www.w3.org/ns/activitystreams',
      'https://w3id.org/security/v1',
      {
        discoverable: 'toot:discoverable',
        toot: 'http://joinmastodon.org/ns#',
      },
    ],
    id: actorId,
    type: 'Person',
    preferredUsername: username,
    name: user.displayName || user.name,
    summary: (settings.publicProfile.showBio && user.bio) || '',
    url: profileUrl,
    inbox: `${actorId}/inbox`,
    outbox: `${actorId}/outbox`,
    followers: `${actorId}/followers`,
    following: `${actorId}/following`,
    discoverable: settings.discoverable,
    published: user.createdAt.toISOString(),
    attachment: attachment.length > 0 ? attachment : undefined,
    icon: actorImage(settings.publicProfile.showAvatar, user.profilePhoto),
    image: actorImage(settings.publicProfile.showCoverImage, user.coverImage),
  };
}

export function buildActivityPubNote({ post, actorUserId }: PostInput) {
  const actorId = buildAbsoluteUrl(`/ap/actors/${actorUserId}`);
  const noteId = buildAbsoluteUrl(`/ap/objects/post/${post.slug}`);
  const canonicalUrl = buildAbsoluteUrl(`/feed/${post.slug}`);
  const content = sanitizeNoteContent(post.content || '');

  return {
    '@context': 'https://www.w3.org/ns/activitystreams',
    id: noteId,
    type: 'Note',
    attributedTo: actorId,
    url: canonicalUrl,
    published: post.createdAt.toISOString(),
    updated: post.updatedAt.toISOString(),
    to: ['https://www.w3.org/ns/activitystreams#Public'],
    cc: [`${actorId}/followers`],
    content,
    contentMap: {
      en: content,
    },
    summary: escapeHtml(post.plainText || ''),
  };
}

export function buildOrderedCollection(
  id: string,
  orderedItems: unknown[],
) {
  return {
    '@context': 'https://www.w3.org/ns/activitystreams',
    id,
    type: 'OrderedCollection',
    totalItems: orderedItems.length,
    orderedItems,
  };
}
