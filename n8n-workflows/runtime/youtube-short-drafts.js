const {safeCode} = require('./youtube-meta-preflight');

const failure = (httpCode, code, message) => ({
  httpCode,
  response: {status: 'error', step: 'short-draft-list', code, message, youtubeModified: false},
});

function read(state, endpoint, query) {
  const remaining = state.deadline - Date.now();
  if (remaining < 1000) {
    return failure(504, 'LOOKUP_TIMEOUT', 'A teljes feltöltéslista ellenőrzése túllépte az időkorlátot.');
  }
  return {
    response: {status: 'short-draft-read'},
    state,
    action: {endpoint, query, timeout: Math.min(15000, remaining)},
  };
}

function listUploads(state) {
  if (state.pageToken && state.pageTokens.includes(state.pageToken)) {
    return failure(502, 'INVALID_PAGE_TOKEN', 'A YouTube API ismétlődő lapozási tokent adott vissza.');
  }
  if (state.pageToken) state.pageTokens.push(state.pageToken);
  return read(state, 'playlistItems', {
    part: 'snippet,contentDetails',
    fields: 'nextPageToken,items(snippet/title,contentDetails/videoId)',
    playlistId: state.playlistId,
    maxResults: 50,
    ...(state.pageToken ? {pageToken: state.pageToken} : {}),
  });
}

function start({channelId, prefix}) {
  return read({
    channelId, prefix, candidates: [], pageTokens: [], deadline: Date.now() + 75000,
  }, 'channels', {part: 'contentDetails', mine: true});
}

function matchesTitle(title, prefix) {
  return typeof title === 'string' && title.toLowerCase().startsWith(prefix.toLowerCase());
}

function finishPage(state) {
  if (state.pageToken) return listUploads(state);
  const candidates = [...new Map(state.candidates.map((candidate) => [candidate.videoId, candidate])).values()];
  candidates.sort((a, b) => a.title.localeCompare(b.title, 'hu', {numeric: true}) || a.videoId.localeCompare(b.videoId));
  return {
    httpCode: 200,
    response: {
      status: 'listed', prefix: state.prefix, candidates,
      selectionRequired: candidates.length > 0, youtubeModified: false,
    },
  };
}

function advance({state, action, api}) {
  if (api.statusCode !== 200 || !Array.isArray(api.body?.items)) {
    return failure(502, 'YOUTUBE_READ_FAILED', 'A YouTube-lekérdezés sikertelen (' +
      safeCode(api.statusCode, 'INVALID_RESPONSE') + ').');
  }
  const {items, nextPageToken} = api.body;
  if (action.endpoint === 'channels') {
    state.playlistId = items.find((item) => item.id === state.channelId)?.contentDetails?.relatedPlaylists?.uploads;
    if (!state.playlistId) {
      return failure(403, 'AUTH_CHANNEL_MISMATCH', 'A csatorna feltöltései nem érhetők el a beállított YouTube-fiókkal.');
    }
    return listUploads(state);
  }
  if (action.endpoint === 'playlistItems') {
    state.pageToken = nextPageToken;
    const ids = [...new Set(items.filter((item) => matchesTitle(item.snippet?.title, state.prefix))
      .map((item) => item.contentDetails?.videoId).filter(Boolean))];
    if (!ids.length) return finishPage(state);
    return read(state, 'videos', {
      part: 'snippet,status',
      fields: 'items(id,snippet(title,channelId),status(privacyStatus,publishAt,uploadStatus))',
      id: ids.join(','),
    });
  }
  if (action.endpoint !== 'videos') return failure(500, 'INVALID_ACTION', 'Ismeretlen keresési lépés.');
  for (const {id, snippet, status} of items) {
    if (snippet?.channelId === state.channelId && matchesTitle(snippet.title, state.prefix) &&
        status?.privacyStatus === 'private' && !status.publishAt &&
        ['uploaded', 'processed'].includes(status.uploadStatus)) {
      state.candidates.push({videoId: id, title: snippet.title, url: 'https://youtu.be/' + id});
    }
  }
  return finishPage(state);
}

if (require.main === module) {
  let executionId;
  try {
    const input = JSON.parse(Buffer.from(process.argv[2] || '', 'base64').toString('utf8'));
    executionId = input.executionId;
    const result = advance(input);
    result.response.executionId = executionId;
    console.log(JSON.stringify(result));
  } catch {
    const result = failure(500, 'LOOKUP_FAILED', 'A Shortok keresése belső hibával leállt.');
    result.response.executionId = executionId;
    console.log(JSON.stringify(result));
  }
}
module.exports = {start, advance};
