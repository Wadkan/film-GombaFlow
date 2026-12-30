// Executed in the n8n container, never in the external task runners.
const fs = require('node:fs');

const fail = (httpCode, step, code, message) => ({
  httpCode,
  response: {status: 'error', step, code, message, partialSuccess: false, youtubeModified: false},
});

function isFutureTimestamp(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-](\d{2}):(\d{2}))$/.exec(value);
  if (!match) return false;
  const [, year, month, day, hour, minute, second, zone, offsetHour, offsetMinute] = match;
  const days = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  return Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= days &&
    Number(hour) <= 23 && Number(minute) <= 59 && Number(second) <= 59 &&
    (zone === 'Z' || (Number(offsetHour) <= 23 && Number(offsetMinute) <= 59)) &&
    Number.isFinite(Date.parse(value)) && Date.parse(value) > Date.now();
}

function run(input) {
  const meta = input.body;
  if (input.operation === 'list-short-drafts') {
    if (typeof meta?.titlePrefix !== 'string' || !meta.titlePrefix.trim() || meta.titlePrefix.length > 100) {
      return fail(400, 'input', 'INVALID_PREFIX', 'Adj meg egy legfeljebb 100 karakteres címelőtagot.');
    }
    const channelsPath = process.env.YOUTUBE_META_CHANNELS_PATH || '/data/youtube-meta-config/channels.json';
    const registry = JSON.parse(fs.readFileSync(channelsPath, 'utf8'));
    const channel = registry.channels.find(item => item.enabled && item.key === meta.channelKey &&
      item.youtubeCredential?.type === 'youTubeOAuth2Api' && item.youtubeCredential.id === input.credentialId);
    if (!channel) {
      return fail(403, 'channel-registry', 'CHANNEL_MISMATCH', 'A csatorna nem egyezik a beállított YouTube-fiókkal.');
    }
    return require('./youtube-short-drafts').start({channelId: channel.youtubeChannelId, prefix: meta.titlePrefix.trim()});
  }
  if (!['check', 'preflight', 'update', 'schedule-long'].includes(input.operation)) {
    return fail(400, 'input', 'INVALID_OPERATION', 'Ismeretlen YouTube-metaadat-művelet.');
  }
  const scheduling = input.operation === 'schedule-long';
  if (!meta || typeof meta !== 'object' || Array.isArray(meta) ||
      meta.status !== (scheduling ? 'updated' : 'ready')) {
    return fail(400, 'input', 'INVALID_META', scheduling ?
      'Igazoltan frissített long meta JSON szükséges.' : 'Ready állapotú meta JSON objektum szükséges.');
  }
  const unlistedLong = meta.privacyStatus === 'unlisted' &&
    typeof meta.thumbnailPrompt === 'string' && Boolean(meta.thumbnailPrompt.trim());
  const strings = ['channelKey', 'youtubeChannelId', 'videoId', 'title', 'description', 'categoryId',
    'playlistId', 'privacyStatus', 'youtube_scheduled_at'];
  if (strings.some(key => typeof meta[key] !== 'string' || !meta[key].trim()) ||
      !Array.isArray(meta.tags) || meta.tags.some(tag => typeof tag !== 'string' || !tag.trim()) ||
      Array.from(meta.title).length > 100 || (!unlistedLong && meta.privacyStatus !== 'private') ||
      (scheduling && !unlistedLong) ||
      !isFutureTimestamp(meta.youtube_scheduled_at)) {
    return fail(400, 'input', 'INVALID_FIELDS', 'Hiányos vagy hibás metaadat, láthatóság vagy jövőbeli időzítés.');
  }
  const channelsPath = process.env.YOUTUBE_META_CHANNELS_PATH || '/data/youtube-meta-config/channels.json';
  const registry = JSON.parse(fs.readFileSync(channelsPath, 'utf8'));
  const channel = registry.channels.find(item => item.enabled && item.key === meta.channelKey);
  if (channel && (!channel.youtubeCredential || !channel.youtubeChannelId || !channel.youtubeCategory)) {
    return fail(400, 'channel-registry', 'CHANNEL_API_NOT_CONFIGURED', 'A kiválasztott csatorna YouTube API-kapcsolata nincs beállítva.');
  }
  if (!channel || channel.youtubeChannelId !== meta.youtubeChannelId ||
      String(channel.youtubeCategory.categoryId) !== meta.categoryId) {
    return fail(400, 'channel-registry', 'CHANNEL_MISMATCH', 'A csatorna vagy kategória nem egyezik a regiszterrel.');
  }
  if (!scheduling && !/^#[\p{L}\p{M}\p{N}\p{Pc}]+$/u.test(channel.channelHashtag)) {
    return fail(500, 'channel-registry', 'INVALID_CHANNEL_HASHTAG', 'A kiválasztott csatorna channelHashtag beállítása hiányzik vagy érvénytelen.');
  }
  if (!scheduling &&
      !meta.title.replace(/\p{Variation_Selector}/gu, '')
        .split(/[^#\p{L}\p{M}\p{N}\p{Pc}]+/u).includes(channel.channelHashtag)) {
    return fail(400, 'input', 'MISSING_TITLE_HASHTAG', `A címben kötelező a ${channel.channelHashtag} hashtag.`);
  }
  if (input.operation === 'check') {
    return {httpCode: 200, response: {status: 'validated', step: 'connection',
      videoId: meta.videoId, youtubeModified: false,
      message: 'A védett kapcsolat és a bemenet ellenőrzése sikeres. YouTube-ellenőrzés még nem történt.'}};
  }
  if (!channel.youtubeCredential || channel.youtubeCredential.type !== 'youTubeOAuth2Api' ||
      channel.youtubeCredential.id !== input.credentialId) {
    return fail(500, 'channel-registry', 'CREDENTIAL_CONFIG_MISMATCH',
      'A csatorna credential-hivatkozása nem egyezik a telepített workflow-val; telepítsd újra a workflow-t.');
  }
  if (input.operation === 'preflight') {
    return {httpCode: 200, response: {status: 'preflight-ready', youtubeModified: false},
      preflight: {meta, credentialId: channel.youtubeCredential.id}};
  }
  return require('./youtube-meta-update').start(meta, String(input.executionId || ''), input.operation);
}

let input;
try {
  input = JSON.parse(Buffer.from(process.argv[2] || '', 'base64').toString('utf8'));
  const result = run(input);
  result.response.executionId = String(input.executionId || '');
  console.log(JSON.stringify(result));
} catch (error) {
  const result = fail(500, 'connection-handler', 'INTERNAL_ERROR',
    'Belső feldolgozási hiba; ellenőrizd az n8n futást és a helyi konfigurációt.');
  result.response.executionId = String(input?.executionId || '');
  console.log(JSON.stringify(result));
}
