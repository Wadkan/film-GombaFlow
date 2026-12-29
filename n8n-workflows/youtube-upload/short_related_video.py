#!/usr/bin/env python3
"""Set Related Video on the verified Shorts in one approved batch."""

import argparse
import json
import os
import pathlib
import re
import sys

from youtube_studio import ORIGIN, StudioError, cdp_endpoint, profile_lock

VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")


def read_batch(paths, channel_id, related_id):
    if not VIDEO_ID.fullmatch(related_id):
        raise StudioError("INVALID_TARGET", "Érvénytelen kapcsolódó videóazonosító.")
    shorts = []
    for path in paths:
        meta = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(meta, dict):
            raise StudioError("INVALID_BATCH", "A Short metaadata nem JSON-objektum.")
        video_id = meta.get("videoId")
        result = meta.get("updateResult")
        if (
            meta.get("youtubeChannelId") != channel_id
            or meta.get("status") != "updated"
            or "thumbnailPrompt" in meta
            or not isinstance(video_id, str)
            or not VIDEO_ID.fullmatch(video_id)
            or video_id == related_id
            or video_id in shorts
            or not isinstance(result, dict)
            or result.get("videoId") != video_id
            or result.get("status") != "updated"
            or result.get("step") != "verification"
            or result.get("partialSuccess") is not False
        ):
            raise StudioError("INVALID_BATCH", f"Nem igazolt vagy ismételt Short: {path.name}")
        shorts.append(video_id)
    return shorts


def set_related(page, short_id, related_id, title, outcome):
    from playwright.sync_api import expect

    page.set_default_timeout(10000)
    page.set_default_navigation_timeout(15000)
    edit_url = f"{ORIGIN}/video/{short_id}/edit"
    outcome["step"] = "open-short"
    page.goto(f"{edit_url}?hl=en", wait_until="domcontentloaded")
    field = page.locator("ytcp-video-metadata-editor-sidepanel ytcp-dropdown-trigger").filter(
        has=page.locator(".label-text").get_by_text(re.compile(r"^Related video$", re.I))
    )
    save = page.locator("ytcp-button#save").get_by_role("button", name="Save", exact=True)
    if page.url.split("?", 1)[0] != edit_url:
        raise StudioError("UNEXPECTED_PAGE", "A kért Short szerkesztőoldala nem nyílt meg.")
    field.wait_for()
    outcome["step"] = "check-clean-editor"
    expect(save).to_be_disabled()

    # The picker's thumbnail URL carries the video ID. Search text only narrows the list.
    thumbnail = ", ".join(
        f"[style*='/{kind}/{related_id}/'], img[src*='/{kind}/{related_id}/']"
        for kind in ("vi", "vi_webp")
    )
    if field.locator(thumbnail).count():
        outcome["status"] = "already-set"
        return

    title_line = re.compile(rf"(?:^|\n)\s*{re.escape(title)}\s*(?:$|\n)")
    outcome["step"] = "pick-target"
    field.click()
    dialog = page.locator("ytcp-dialog.ytcp-video-pick-dialog tp-yt-paper-dialog:visible")
    dialog.locator("input:visible").fill(title)
    card = dialog.locator("ytcp-entity-card:visible").filter(has=page.locator(thumbnail))
    card.click()
    dialog.wait_for(state="hidden")
    expect(field).to_have_text(title_line, use_inner_text=True)
    if field.locator(thumbnail).count() and save.is_disabled():
        outcome["status"] = "already-set"
        return
    expect(save).to_be_enabled()
    if page.url.split("?", 1)[0] != edit_url:
        raise StudioError("UNEXPECTED_PAGE", "A mentés előtt megváltozott a Short oldala.")

    confirmation = page.locator("#paper-toast").get_by_text("Changes saved", exact=True)
    confirmation.wait_for(state="hidden")
    outcome["step"] = "save-and-verify"
    outcome["status"] = "save-unverified"
    save.click()
    confirmation.wait_for(state="visible")
    page.reload(wait_until="domcontentloaded")
    expect(page).to_have_url(re.compile(rf"^{re.escape(edit_url)}(?:\?.*)?$"))
    expect(field).to_have_text(title_line, use_inner_text=True)
    outcome["status"] = "saved" if field.locator(thumbnail).count() else "saved-title-verified"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel-id", required=True)
    parser.add_argument("--related-id", required=True)
    parser.add_argument("--related-title", required=True)
    parser.add_argument(
        "--cdp-endpoint", default=os.environ.get("YOUTUBE_STUDIO_CDP_ENDPOINT", "auto")
    )
    parser.add_argument("meta", nargs="+", type=pathlib.Path)
    args = parser.parse_args()
    output = {"status": "error", "shorts": []}
    try:
        from playwright.sync_api import Error, sync_playwright

        if not args.related_title.strip() or not re.fullmatch(
            r"UC[A-Za-z0-9_-]{22}", args.channel_id
        ):
            raise StudioError("INVALID_INPUT", "A csatornaazonosító és a célvideó címe szükséges.")
        shorts = read_batch(args.meta, args.channel_id, args.related_id)
        endpoint = cdp_endpoint(args.cdp_endpoint)
        output["shorts"] = [
            {
                "videoId": short_id,
                "studioUrl": f"{ORIGIN}/video/{short_id}/edit",
                "status": "pending",
            }
            for short_id in shorts
        ]
        # Dedicated lock and tabs. This workflow never acquires the long Studio workflow's lock.
        with (
            profile_lock(pathlib.Path("/tmp/youtube-short-related-video")),
            sync_playwright() as pw,
        ):
            print(
                "Kapcsolódás a Chrome-hoz. Fogadd el, ha a Chrome engedélyt kér.", file=sys.stderr
            )
            browser = pw.chromium.connect_over_cdp(endpoint, timeout=120000, no_defaults=True)
            if len(browser.contexts) != 1:
                raise StudioError("BROWSER_CONTEXT_AMBIGUOUS", "Egy Chrome-környezet szükséges.")
            for item in output["shorts"]:
                page = browser.contexts[0].new_page()
                try:
                    set_related(page, item["videoId"], args.related_id, args.related_title, item)
                except (Error, AssertionError, StudioError) as exc:
                    if item["status"] == "pending":
                        item["status"] = "blocked"
                    item["code"] = getattr(exc, "code", "STUDIO_UI_NOT_VERIFIED")
                    break
                finally:
                    page.close(run_before_unload=False)
            else:
                output["status"] = "success"
    except StudioError as exc:
        output.update(code=exc.code, message=str(exc))
    except (OSError, ValueError):
        output["code"] = "BATCH_FILE_UNREADABLE"
    except Exception as exc:
        output["code"] = getattr(exc, "code", "RELATED_VIDEO_RUN_FAILED")
    print(json.dumps(output, ensure_ascii=False))
    return 0 if output["status"] == "success" else 1


if __name__ == "__main__":
    sys.exit(main())
