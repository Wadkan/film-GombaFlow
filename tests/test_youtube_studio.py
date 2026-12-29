"""Real Chromium + loopback HTML; no real authentication or YouTube requests."""

import copy
import http.server
import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import MagicMock, patch

ROOT = pathlib.Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "n8n-workflows/youtube-upload/youtube_studio.py"
spec = importlib.util.spec_from_file_location("youtube_studio", SCRIPT)
studio = importlib.util.module_from_spec(spec)
spec.loader.exec_module(studio)
with patch.object(sys, "path", [str(SCRIPT.parent), *sys.path]):
    import short_related_video

META = {
    "status": "updated",
    "videoId": "abcdefghijk",
    "defaultLanguage": "hu",
    "thumbnailPrompt": "Téli SUP-túra, kék háttér.\nFelirat: FAGYOS KALAND",
    "updateResult": {
        "status": "updated",
        "step": "verification",
        "videoId": "abcdefghijk",
        "partialSuccess": False,
        "youtubeModified": True,
    },
}


def result():
    return {
        "status": "error",
        "step": "input",
        "steps": {"language": "pending"},
    }


class InputTests(unittest.TestCase):
    def test_related_batch_requires_verified_short_metadata(self):
        channel_id = "UC" + "a" * 22
        short = {key: value for key, value in META.items() if key != "thumbnailPrompt"}
        short["youtubeChannelId"] = channel_id
        target_id = "12345678901"
        with tempfile.TemporaryDirectory(dir="/tmp") as directory:
            path = pathlib.Path(directory) / "short.json"
            path.write_text(json.dumps(short))
            self.assertEqual(
                short_related_video.read_batch([path], channel_id, target_id), [short["videoId"]]
            )
            for changes in (
                {"status": "ready"},
                {"youtubeChannelId": "UC" + "b" * 22},
                {"thumbnailPrompt": "Long workflow"},
                {"updateResult": META["updateResult"] | {"videoId": target_id}},
            ):
                with self.subTest(changes=changes):
                    path.write_text(json.dumps(short | changes))
                    with self.assertRaises(short_related_video.StudioError):
                        short_related_video.read_batch([path], channel_id, target_id)

    def test_validation_and_file_immutability(self):
        with tempfile.TemporaryDirectory(dir="/tmp") as directory:
            path = pathlib.Path(directory) / "meta.json"
            original = json.dumps(META).encode()
            path.write_bytes(original)
            self.assertEqual(studio.read_meta(path), META)
            self.assertEqual(path.read_bytes(), original)
            path.write_text(json.dumps({k: v for k, v in META.items() if k != "thumbnailPrompt"}))
            with self.assertRaises(studio.StudioError):
                studio.read_meta(path)
            changes = [
                {"status": "ready"},
                {"status": "updating"},
                {"status": "unknown"},
                {"videoId": "../escape"},
                {"defaultLanguage": ""},
                {"thumbnailPrompt": " "},
                {"thumbnailPrompt": None},
                {"updateResult": None},
            ]
            for change in changes:
                with self.subTest(change=change):
                    path.write_text(json.dumps(META | change))
                    with self.assertRaises(studio.StudioError):
                        studio.read_meta(path)
            for key, value in [
                ("status", "unknown"),
                ("videoId", "xxxxxxxxxxx"),
                ("step", "video-update"),
                ("partialSuccess", True),
                ("youtubeModified", None),
                ("youtubeModified", 0),
            ]:
                with self.subTest(key=key, value=value):
                    path.write_text(
                        json.dumps(META | {"updateResult": META["updateResult"] | {key: value}})
                    )
                    with self.assertRaises(studio.StudioError):
                        studio.read_meta(path)

    def test_json_stdout_and_nonzero_exit(self):
        process = subprocess.run(
            [sys.executable, str(SCRIPT), "studio", "/tmp/no-such-studio-meta.json"],
            capture_output=True,
            text=True,
        )
        self.assertEqual(process.returncode, 2)
        self.assertEqual(json.loads(process.stdout)["code"], "INVALID_INPUT")
        self.assertTrue(process.stderr)

    def test_profile_rejects_repository_and_daily_profile(self):
        for path in [
            ROOT / "youtube-studio",
            pathlib.Path.home() / "Library/Application Support/Google/Chrome",
        ]:
            with self.assertRaises(studio.StudioError):
                studio.profile_path(str(path))

    def test_profile_lock_rejects_concurrency(self):
        with tempfile.TemporaryDirectory(dir="/tmp") as directory:
            path = pathlib.Path(directory) / "youtube-studio"
            with (
                studio.profile_lock(path),
                self.assertRaises(studio.StudioError) as failure,
                studio.profile_lock(path),
            ):
                pass
            self.assertEqual(failure.exception.code, "PROFILE_BUSY")

    def test_partial_machine_result(self):
        def fail(args, output):
            output.update(step="language")
            output["steps"].update(madeForKids="saved", language="save-unverified")
            raise studio.StudioError("UI_NOT_VERIFIABLE", "not saved")

        import contextlib
        import io

        stdout = io.StringIO()
        with (
            patch.object(studio, "execute", fail),
            contextlib.redirect_stdout(stdout),
            contextlib.redirect_stderr(io.StringIO()),
        ):
            code = studio.main(["studio", "/tmp/meta.json"])
        output = json.loads(stdout.getvalue())
        self.assertEqual(code, 1)
        self.assertEqual(output["status"], "unknown")
        self.assertTrue(output["partialSuccess"])
        self.assertEqual(output["uncertainSteps"], ["language"])
        self.assertEqual(output["step"], "language")

    def test_cdp_endpoint_rejects_remote_or_credentialed_addresses(self):
        for address in [
            "https://example.com:9222",
            "http://example.com:9222",
            "http://localhost",
            "http://user:secret@localhost:9222",
            "ws://127.0.0.1:99999",
            "file:///tmp/socket",
        ]:
            with self.subTest(address=address), self.assertRaises(studio.StudioError):
                studio.cdp_endpoint(address)
        self.assertEqual(studio.cdp_endpoint("http://127.0.0.1:9222"), "http://127.0.0.1:9222")

    def test_cdp_auto_uses_native_chrome_discovery(self):
        self.assertEqual(studio.cdp_endpoint("auto"), "chrome")

    def test_connected_handoff_keeps_browser_context_and_tab_open(self):
        playwright = MagicMock()
        browser = playwright.chromium.connect_over_cdp.return_value
        context = MagicMock()
        browser.contexts = [context]
        with patch.object(studio, "Studio") as adapter, patch("builtins.print"):
            studio.execute_connected(playwright, "http://127.0.0.1:9222", META, result())
        playwright.chromium.connect_over_cdp.assert_called_once_with(
            "http://127.0.0.1:9222", timeout=120000, no_defaults=True
        )
        adapter.return_value.run.assert_called_once()
        adapter.return_value.prepare_thumbnail.assert_called_once()
        context.new_page.assert_called_once()
        browser.close.assert_not_called()
        context.close.assert_not_called()
        context.new_page.return_value.close.assert_not_called()
        playwright.chromium.launch.assert_not_called()
        playwright.chromium.launch_persistent_context.assert_not_called()

    def test_cdp_failure_never_launches_browser(self):
        from playwright.sync_api import Error

        playwright = MagicMock()
        playwright.chromium.connect_over_cdp.side_effect = Error("refused")
        with self.assertRaises(studio.StudioError) as failure:
            studio.execute_connected(playwright, "http://127.0.0.1:9222", META, result())
        self.assertEqual(failure.exception.code, "CDP_CONNECTION_FAILED")
        playwright.chromium.launch.assert_not_called()
        playwright.chromium.launch_persistent_context.assert_not_called()


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        body = (ROOT / "tests/fixtures/youtube-studio.html").read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class BrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Missing Playwright/browser is an actionable failure, never a skipped green suite.
        from playwright.sync_api import sync_playwright

        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.addClassCleanup(cls.server.server_close)
        cls.addClassCleanup(cls.server.shutdown)
        cls.origin = f"http://127.0.0.1:{cls.server.server_port}"
        cls.playwright = sync_playwright().start()
        cls.addClassCleanup(cls.playwright.stop)
        cls.browser = cls.playwright.chromium.launch(headless=True)
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.context = self.browser.new_context()
        self.addCleanup(self.context.close)
        self.external = []

        def route(request):
            if request.request.url.startswith(self.origin + "/"):
                request.continue_()
            else:
                self.external.append(request.request.url)
                request.abort()

        self.context.route("**/*", route)
        self.page = self.context.new_page()
        self.page.goto(self.origin)
        self.output = result()
        self.origin_patch = patch.object(studio, "ORIGIN", self.origin)
        self.origin_patch.start()
        self.addCleanup(self.origin_patch.stop)
        self.addCleanup(lambda: self.assertEqual(self.external, []))
        self.adapter = studio.Studio(self.page, copy.deepcopy(META), self.output, timeout=1500)

    def fault(self, value):
        self.page.evaluate("value => localStorage.setItem('fault', value)", value)

    def test_related_video_selects_by_id_and_leaves_existing_edits_alone(self):
        short_id = META["videoId"]
        target_id = "12345678901"
        edit_url = f"{self.origin}/video/{short_id}/edit?hl=en"
        self.page.set_default_timeout(1000)
        self.page.route(
            edit_url,
            lambda route: route.fulfill(
                content_type="text/html",
                body="""
                <ytcp-button id="save" style="display: contents">
                    <ytcp-button-shape><button disabled>Save</button></ytcp-button-shape>
                </ytcp-button>
                <div id="paper-toast" hidden><span>Changes saved</span></div>
                <ytcp-video-metadata-editor-sidepanel><ytcp-dropdown-trigger>
                    <div class="label-text">Related video</div><div id="current">None</div>
                </ytcp-dropdown-trigger></ytcp-video-metadata-editor-sidepanel>
                <ytcp-dialog class="ytcp-video-pick-dialog"><tp-yt-paper-dialog hidden>
                    <input>
                    <ytcp-entity-card><div style="--thumb: /vi/wrongvideo1/frame.jpg">Same title</div></ytcp-entity-card>
                    <ytcp-entity-card><div style="--thumb: /vi/12345678901/frame.jpg">Same title</div></ytcp-entity-card>
                </tp-yt-paper-dialog></ytcp-dialog>
                <script>
                    const dialog = document.querySelector('tp-yt-paper-dialog');
                    const save = document.querySelector('#save button');
                    const current = document.querySelector('#current');
                    current.textContent = localStorage.getItem('savedId') ? 'Same title' : 'None';
                    save.disabled = !localStorage.getItem('dirty');
                    document.querySelector('ytcp-dropdown-trigger').onclick = () => { dialog.hidden = false; };
                    for (const card of document.querySelectorAll('ytcp-entity-card')) {
                        card.onclick = () => {
                            window.selected = card.firstElementChild.getAttribute('style').split('/')[2];
                            current.textContent = card.innerText;
                            save.disabled = false;
                            dialog.hidden = true;
                        };
                    }
                    save.onclick = () => {
                        localStorage.setItem('savedId', window.selected);
                        document.querySelector('#paper-toast').hidden = false;
                    };
                </script>
                """,
            ),
        )
        with patch.object(short_related_video, "ORIGIN", self.origin):
            output = {"status": "pending"}
            short_related_video.set_related(self.page, short_id, target_id, "Same title", output)
            self.assertEqual(self.page.evaluate("localStorage.getItem('savedId')"), target_id)
            self.assertEqual(output["status"], "saved-title-verified")

            self.page.evaluate("localStorage.setItem('dirty', '1')")
            output = {"status": "pending"}
            with self.assertRaises(AssertionError):
                short_related_video.set_related(
                    self.page, short_id, target_id, "Same title", output
                )
            self.assertEqual(output["status"], "pending")
            self.assertTrue(self.page.locator("tp-yt-paper-dialog").is_hidden())
            self.assertEqual(self.page.evaluate("localStorage.getItem('savedId')"), target_id)

    def test_thumbnail_handoff_preserves_endscreen_without_reload_or_sending(self):
        old_endscreen = '[{"type":"Video","id":"previous"}]'
        self.page.evaluate("value => localStorage.setItem('elements', value)", old_endscreen)
        navigations = []
        self.page.on("framenavigated", lambda frame: navigations.append(frame.url))
        self.adapter.run()
        self.adapter.prepare_thumbnail()

        panel = self.page.locator("#ask-panel")
        self.assertEqual(panel.get_by_role("textbox").input_value(), studio.thumbnail_message(META))
        self.assertEqual(navigations, [f"{self.origin}/video/{META['videoId']}/edit?hl=en"])
        self.assertEqual(self.page.evaluate("localStorage.getItem('elements')"), old_endscreen)
        self.assertFalse(self.page.evaluate("window.endscreenOpened"))
        self.assertFalse(self.page.evaluate("window.pickerOpened"))
        self.assertEqual(self.page.evaluate("window.sent || 0"), 0)
        self.assertEqual(self.output["steps"]["language"], "saved")
        self.assertEqual(self.output["steps"]["thumbnail"], "prepared")
        self.assertFalse(self.page.is_closed())

    def test_thumbnail_does_not_overwrite_existing_draft(self):
        self.adapter.run()
        self.page.locator("#ask-prompt").evaluate("el => el.value='Kézi piszkozat'")
        with self.assertRaises(studio.StudioError):
            self.adapter.prepare_thumbnail()
        self.assertEqual(self.page.locator("#ask-prompt").input_value(), "Kézi piszkozat")

    def test_thumbnail_supports_contenteditable_prompt(self):
        self.adapter.run()
        self.page.locator("#ask-prompt").evaluate("""el => {
            const box = document.createElement('div');
            box.id = 'ask-prompt'; box.contentEditable = 'true';
            box.setAttribute('role', 'textbox');
            box.setAttribute('aria-label', 'Ask something');
            el.replaceWith(box);
        }""")
        self.adapter.prepare_thumbnail()
        # Chromium renders blank paragraphs in contenteditable with extra separators.
        # The complete original thumbnail prompt must still survive unchanged.
        self.assertTrue(
            self.page.locator("#ask-prompt").inner_text().endswith(META["thumbnailPrompt"])
        )
        self.assertEqual(self.page.evaluate("window.sent || 0"), 0)

    def test_custom_studio_language_dropdown(self):
        self.fault("custom-language")
        self.adapter.run()
        self.assertEqual(self.output["steps"]["language"], "saved")
        self.assertEqual(self.page.locator("#video-language").inner_text(), "Hungarian")

    def test_nested_buttons_resolve_to_one_click_target(self):
        self.page.set_content("""
            <ytcp-button role="button" aria-label="End screen">
                <button onclick="window.clicked=(window.clicked||0)+1">End screen</button>
            </ytcp-button>""")
        target = self.adapter.button(self.page, "End screen")
        self.assertEqual(target.count(), 1)
        target.click()
        self.assertEqual(self.page.evaluate("window.clicked"), 1)

    def test_custom_button_without_native_role_remains_supported(self):
        self.page.set_content("""<ytcp-button onclick="window.clicked=true">Save</ytcp-button>""")
        self.adapter.button(self.page, "Save").click()
        self.assertTrue(self.page.evaluate("window.clicked"))

    def test_separate_same_named_buttons_remain_ambiguous(self):
        self.page.set_content("<button>Save</button><button>Save</button>")
        self.assertEqual(self.adapter.button(self.page, "Save").count(), 2)

    def test_composite_language_button_saves_only_when_needed(self):
        self.fault("composite-language")
        self.adapter.run()
        self.assertEqual(self.output["steps"]["language"], "saved")
        self.assertEqual(self.page.evaluate("localStorage.getItem('language')"), "hu")
        saves = self.page.evaluate("localStorage.getItem('saves')")
        self.adapter.run()
        self.assertEqual(self.page.evaluate("localStorage.getItem('saves')"), saves)

    def test_composite_language_without_selection_state_saves_and_prepares_prompt(self):
        self.fault("composite-language-no-selection")
        self.adapter.run()
        self.adapter.prepare_thumbnail()

        self.assertEqual(self.output["steps"]["language"], "saved")
        self.assertEqual(self.page.evaluate("localStorage.getItem('language')"), "hu")
        self.assertEqual(
            self.page.get_by_label("Ask something").input_value(), studio.thumbnail_message(META)
        )

    def test_composite_language_does_not_treat_help_text_as_selected_value(self):
        self.fault("composite-language")
        self.adapter.open_details()
        self.page.get_by_role("button", name="Video language", exact=False).evaluate(
            "el => el.textContent='Video language Hungarian is available. English'"
        )
        self.assertFalse(self.adapter.language_matches())

    def test_language_id_wrapper_does_not_duplicate_inner_button(self):
        self.fault("composite-language")
        self.adapter.open_details()
        self.page.get_by_role("button", name="Video language", exact=False).evaluate("""el => {
            const wrapper = document.createElement('div');
            wrapper.id = 'video-language';
            el.replaceWith(wrapper); wrapper.append(el);
        }""")
        self.assertEqual(self.adapter.language_control().count(), 1)
        self.assertFalse(self.adapter.language_matches())

    def test_save_timeout_is_bounded_and_remains_unverified(self):
        from playwright.sync_api import TimeoutError as PlaywrightTimeout

        self.fault("language-timeout")
        with self.assertRaises((PlaywrightTimeout, AssertionError)):
            self.adapter.run()
        self.assertEqual(self.output["steps"]["language"], "save-unverified")

    def test_save_confirmation_is_enough_when_save_button_stays_enabled(self):
        self.page.evaluate("localStorage.setItem('declaration-paid', 'yes')")
        self.fault("save-button-stays-enabled")

        self.adapter.run()
        self.adapter.prepare_thumbnail()

        self.assertEqual(self.output["steps"]["paidPromotion"], "saved")
        self.assertEqual(self.output["steps"]["language"], "saved")
        self.assertEqual(self.output["steps"]["thumbnail"], "prepared")
        self.assertEqual(self.page.evaluate("localStorage.getItem('saves')"), "2")

    def test_login_required_stops_before_writes(self):
        self.fault("login")
        with self.assertRaises(studio.StudioError) as failure:
            self.adapter.run()
        self.assertEqual(failure.exception.code, "LOGIN_REQUIRED")
        self.assertIsNone(self.page.evaluate("localStorage.getItem('saves')"))

    def test_language_waits_for_delayed_save_confirmation(self):
        self.fault("delayed-save")
        self.adapter.run()
        self.assertEqual(self.output["steps"]["language"], "saved")
        self.assertEqual(self.page.evaluate("localStorage.getItem('language')"), "hu")

    def test_all_four_declarations_persist_and_retry_without_saving(self):
        self.page.evaluate("""() => {
            for (const key of ['kids','age','paid','ai']) localStorage.setItem('declaration-' + key, 'yes');
            localStorage.setItem('fault', 'delayed-save');
        }""")
        self.adapter.run()
        for key, _, _ in self.adapter.DECLARATIONS:
            self.assertEqual(self.output["steps"][key], "saved")
        for key in ("kids", "age", "paid", "ai"):
            self.assertEqual(
                self.page.evaluate("key => localStorage.getItem('declaration-' + key)", key), "no"
            )
        saves = self.page.evaluate("localStorage.getItem('saves')")
        self.adapter.run()
        self.assertEqual(self.page.evaluate("localStorage.getItem('saves')"), saves)

    def test_language_without_save_confirmation_still_prepares_prompt(self):
        self.fault("save-no-confirmation")
        self.adapter.run()
        self.adapter.prepare_thumbnail()
        self.assertEqual(self.output["steps"]["language"], "save-unverified")
        self.assertEqual(self.output["steps"]["thumbnail"], "prepared")

    def test_declarations_without_save_confirmation_still_set_language_and_prepare_prompt(self):
        self.page.evaluate("localStorage.setItem('declaration-kids', 'yes')")
        self.fault("save-no-confirmation")
        self.adapter.run()
        self.adapter.prepare_thumbnail()

        self.assertEqual(self.output["steps"]["madeForKids"], "save-unverified")
        self.assertEqual(self.page.evaluate("localStorage.getItem('declaration-kids')"), "no")
        self.assertEqual(self.page.evaluate("localStorage.getItem('language')"), "hu")
        self.assertEqual(
            self.page.get_by_label("Ask something").input_value(), studio.thumbnail_message(META)
        )

    def test_button_ignores_hidden_duplicate_save(self):
        self.page.set_content("<button>Save</button><ytcp-button hidden>Save</ytcp-button>")
        self.assertEqual(self.adapter.button(self.page, "Save").count(), 1)

    def test_persistent_profile_reopens_session(self):
        with tempfile.TemporaryDirectory(dir="/tmp") as folder:
            profile = str(pathlib.Path(folder) / "youtube-studio")
            for iteration in range(2):
                with self.playwright.chromium.launch_persistent_context(
                    profile, headless=True
                ) as context:
                    context.route(
                        "**/*",
                        lambda route: (
                            route.continue_()
                            if route.request.url.startswith(self.origin + "/")
                            else route.abort()
                        ),
                    )
                    page = context.pages[0]
                    page.goto(self.origin)
                    if iteration == 0:
                        page.evaluate("localStorage.setItem('session-marker', 'kept')")
                    else:
                        self.assertEqual(
                            page.evaluate("localStorage.getItem('session-marker')"), "kept"
                        )
