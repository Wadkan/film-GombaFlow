#!/usr/bin/env python3
"""Apply only Studio settings; never write metadata or call the n8n webhook."""

import argparse
import contextlib
import fcntl
import hashlib
import json
import os
import pathlib
import re
import sys
from urllib.parse import urlparse

ROOT = pathlib.Path(__file__).resolve().parents[2]
PROFILE = pathlib.Path.home() / ".config/film-gombaflow/youtube-studio"
ORIGIN = "https://studio.youtube.com"
LOGIN_HELP = "A csatlakoztatott Chrome-ban jelentkezz be a megfelelő YouTube-csatornába."


class StudioError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def read_meta(path):
    try:
        meta = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise StudioError("INVALID_INPUT", "Nem olvasható metaadat-JSON.") from exc
    if not isinstance(meta, dict) or meta.get("status") != "updated":
        raise StudioError("INVALID_INPUT", "A Studio kizárólag updated státuszt fogad el.")
    if not isinstance(meta.get("thumbnailPrompt"), str) or not meta["thumbnailPrompt"].strip():
        raise StudioError(
            "INVALID_INPUT",
            "Hiányzó vagy üres thumbnailPrompt; a jóváhagyott MD-ből szükséges átvenni.",
        )
    patterns = {
        "videoId": r"[A-Za-z0-9_-]{11}",
        "defaultLanguage": r"[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*",
    }
    for key, pattern in patterns.items():
        if not isinstance(meta.get(key), str) or not re.fullmatch(pattern, meta[key]):
            raise StudioError("INVALID_INPUT", f"Hiányzó vagy érvénytelen {key}.")
    result = meta.get("updateResult")
    if (
        not isinstance(result, dict)
        or result.get("status") != "updated"
        or result.get("step") != "verification"
        or result.get("videoId") != meta["videoId"]
        or result.get("partialSuccess") is not False
        or not isinstance(result.get("youtubeModified"), bool)
    ):
        raise StudioError(
            "INVALID_UPDATE_RESULT", "Sikeres, egyező videoId-jú n8n verification szükséges."
        )
    return meta


def thumbnail_message(meta):
    return (
        "Készíts ehhez a kiválasztott videóhoz YouTube-thumbnailt az alábbi "
        "képgenerálási prompt alapján:\n\n" + meta["thumbnailPrompt"]
    )


def profile_path(value):
    path = pathlib.Path(value).expanduser().resolve()
    # Deliberately only support a dedicated profile, never an existing daily browser profile.
    if path == ROOT or ROOT in path.parents or path.name != "youtube-studio":
        raise StudioError(
            "INVALID_PROFILE", "Repón kívüli, youtube-studio nevű külön profil szükséges."
        )
    return path


@contextlib.contextmanager
def profile_lock(path):
    key = hashlib.sha256(str(path).encode()).hexdigest()
    lock = pathlib.Path("/tmp") / f"film-gombaflow-studio-{os.getuid()}-{key}.lock"
    fd = os.open(lock, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as exc:
            raise StudioError(
                "PROFILE_BUSY", "A Studio-profil már használatban van; zárd be a másik futást."
            ) from exc
        yield
    finally:
        os.close(fd)


class Studio:
    """Small fail-closed UI adapter. English UI requested explicitly via hl=en."""

    def __init__(self, page, meta, result, timeout=20000):
        self.page, self.meta, self.result = page, meta, result
        self.timeout = timeout
        page.set_default_timeout(timeout)
        page.set_default_navigation_timeout(timeout)

    def button(self, scope, name):
        # Use the innermost matching control, not both a wrapper and its button.
        # Separate same-named controls deliberately remain a strict-mode error.
        pattern = re.compile(f"^{re.escape(name)}$") if isinstance(name, str) else name
        native = self.page.get_by_role("button", name=name, exact=isinstance(name, str))
        custom = self.page.locator("ytcp-button, tp-yt-paper-button").filter(has_text=pattern)
        return (
            scope.get_by_role("button", name=name, exact=isinstance(name, str))
            .filter(has_not=native)
            .or_(
                scope.locator("ytcp-button, tp-yt-paper-button")
                .filter(has_text=pattern)
                .filter(has_not=native)
                .filter(has_not=custom)
            )
        ).filter(visible=True)

    def check_session(self):
        if urlparse(self.page.url).netloc != urlparse(ORIGIN).netloc:
            raise StudioError("LOGIN_REQUIRED", LOGIN_HELP)
        if self.page.get_by_role("link", name="Sign in", exact=True).is_visible():
            raise StudioError("LOGIN_REQUIRED", LOGIN_HELP)

    def open_details(self):
        self.page.goto(
            f"{ORIGIN}/video/{self.meta['videoId']}/edit?hl=en", wait_until="domcontentloaded"
        )
        self.check_session()
        self.page.locator("ytcp-video-metadata-editor").wait_for(state="visible")
        self.check_session()

    # Scope identical Yes/No labels to their actual Studio components.
    DECLARATIONS = (
        ("madeForKids", "ytkc-made-for-kids-select", r"^No, it.s not made for kids$"),
        (
            "ageRestriction",
            "ytcp-age-restriction-select",
            r"^No, don.t restrict my video to viewers over 18 only$",
        ),
        (
            "paidPromotion",
            "ytcp-paid-product-placement-select",
            r"^No, my video doesn.t include paid promotion$",
        ),
        ("aiUse", "ytkp-altered-content-select", r"^No(?:, AI wasn.t used)?$"),
    )

    def declaration_control(self, key, component, label):
        control = self.page.locator(component).get_by_role("radio", name=re.compile(label))
        if not control.is_visible():
            if key == "ageRestriction":
                expand = self.button(self.page, re.compile(r"^Age restriction"))
            else:
                expand = self.button(self.page, "Show more")
            if expand.is_visible():
                expand.click()
        control.wait_for(state="visible")
        return control

    def set_declarations(self):
        from playwright.sync_api import TimeoutError as PlaywrightTimeout
        from playwright.sync_api import expect

        changed = []
        # Selecting not-made-for-kids first makes the age restriction control available.
        for key, component, label in self.DECLARATIONS:
            self.result["steps"].setdefault(key, "pending")
            control = self.declaration_control(key, component, label)
            if not control.is_checked():
                control.click()
                changed.append(key)
            else:
                self.result["steps"][key] = "unchanged"
        if changed:
            saved = self.save_confirmation()
            saved.wait_for(state="hidden", timeout=self.timeout)
            for key in changed:
                self.result["steps"][key] = "save-unverified"
            self.button(self.page, "Save").click()
            try:
                saved.wait_for(state="visible", timeout=self.timeout)
            except PlaywrightTimeout:
                # Without the confirmation, only continue if Save settled.
                expect(self.button(self.page, "Save")).to_be_disabled(timeout=self.timeout)
                return
            for key in changed:
                self.result["steps"][key] = "saved"

    def save_confirmation(self):
        # Studio repeats this message in a separate accessibility announcer.
        return self.page.locator("#paper-toast").get_by_text("Changes saved", exact=True)

    def language_control(self):
        control = (
            self.page.get_by_role("combobox", name="Video language", exact=True)
            .or_(self.page.locator("#video-language"))
            .or_(self.button(self.page, re.compile(r"^Video language(?:\s|$)")))
        )
        control = control.filter(has_not=control)
        if not control.is_visible():
            self.button(self.page, "Show more").click()
        control.wait_for(state="visible")
        return control

    def language_name(self):
        # Intl covers language codes without a channel-specific or two-language mapping.
        return self.page.evaluate(
            "code => new Intl.DisplayNames(['en'], {type:'language'}).of(code)",
            self.meta["defaultLanguage"],
        )

    def language_matches(self):
        control = self.language_control()
        if control.evaluate("el => el.tagName === 'SELECT'"):
            return control.input_value() == self.meta["defaultLanguage"]
        # The closed control may also contain a label and help text. Inspect the
        # option's selection state instead of parsing those presentation strings.
        control.click()
        option = self.page.get_by_role("option", name=self.language_name(), exact=True)
        option.wait_for(state="visible")
        try:
            return option.get_attribute("aria-selected") == "true"
        finally:
            option.press("Escape")
            option.wait_for(state="hidden")

    def set_language(self):
        from playwright.sync_api import TimeoutError as PlaywrightTimeout
        from playwright.sync_api import expect

        if self.language_matches():
            self.result["steps"]["language"] = "unchanged"
            return
        control = self.language_control()
        if control.evaluate("el => el.tagName === 'SELECT'"):
            control.select_option(self.meta["defaultLanguage"])
        else:
            control.click()
            self.page.get_by_role("option", name=self.language_name(), exact=True).click()
        saved = self.save_confirmation()
        saved.wait_for(state="hidden", timeout=self.timeout)
        self.result["steps"]["language"] = "save-unverified"
        self.button(self.page, "Save").click()
        try:
            saved.wait_for(state="visible", timeout=self.timeout)
        except PlaywrightTimeout:
            expect(self.button(self.page, "Save")).to_be_disabled(timeout=self.timeout)
            return
        self.result["steps"]["language"] = "saved"

    def run(self):
        self.result["step"] = "open-video"
        self.open_details()
        self.result["step"] = "declarations"
        self.set_declarations()
        self.result["step"] = "language"
        self.set_language()

    def prepare_thumbnail(self):
        """Prepare a draft only; the user sends it and owns generation."""

        self.result.update(status="error", step="thumbnail")
        self.result["steps"]["thumbnail"] = "pending"
        self.check_session()
        heading = self.page.get_by_role("heading", name="Ask Studio", exact=True)
        if not heading.is_visible():
            self.button(self.page, "Ask Studio").click()
        heading.wait_for(state="visible")
        self.page.get_by_label("Ask something", exact=True).wait_for(state="visible")
        panel = heading.locator("xpath=..")
        for _ in range(8):
            if panel.get_by_label("Ask something", exact=True).count():
                break
            panel = panel.locator("xpath=..")
        prompt = panel.get_by_label("Ask something", exact=True)
        prompt.wait_for(state="visible")
        existing = (
            prompt.input_value()
            if prompt.evaluate("el => el.matches('input, textarea')")
            else prompt.inner_text()
        )
        message = thumbnail_message(self.meta)
        if existing.strip() and existing != message:
            raise StudioError(
                "ASK_STUDIO_DRAFT_EXISTS", "Az Ask Studio meglévő piszkozatát nem írtam felül."
            )
        prompt.fill(message)
        self.page.bring_to_front()
        self.result["steps"]["thumbnail"] = "prepared"
        self.result.update(status="success", step="handoff", generationStarted=False)


def cdp_endpoint(value):
    if value == "auto":
        # Playwright 1.65 resolves Chrome's UI-enabled debugging endpoint natively.
        return "chrome"
    try:
        parsed = urlparse(value)
        valid = (
            parsed.scheme in {"http", "ws"}
            and parsed.hostname in {"localhost", "127.0.0.1", "::1"}
            and parsed.port is not None
            and not parsed.username
            and not parsed.password
            and not parsed.query
            and not parsed.fragment
        )
    except ValueError:
        valid = False
    if not valid:
        raise StudioError(
            "INVALID_CDP_ENDPOINT", "Porttal megadott helyi HTTP vagy WebSocket CDP-cím szükséges."
        )
    return value


def execute_connected(playwright, endpoint, meta, result, mode="all"):
    from playwright.sync_api import Error

    # Never launch, close, or copy the user's browser/profile. Playwright disconnects
    # when its driver exits; the new Studio tab remains available for manual work.
    print(
        "Kapcsolódás a futó Chrome-hoz; ha új engedélykérés jelenik meg, fogadd el.",
        file=sys.stderr,
        flush=True,
    )
    try:
        browser = playwright.chromium.connect_over_cdp(endpoint, timeout=120000, no_defaults=True)
    except Error as exc:
        raise StudioError(
            "CDP_CONNECTION_FAILED",
            "A Chrome CDP-kapcsolata vagy meglévő lapjainak inicializálása nem fejeződött be. "
            "Ez kapcsolati, engedélyezési vagy nem válaszoló lapból eredő hiba is lehet; "
            "a videó módosítása még nem indult el.",
        ) from exc
    if mode != "thumbnail":
        print(
            "Chrome csatlakoztatva. A Studio-beállítások alkalmazása indul.",
            file=sys.stderr,
            flush=True,
        )
    if len(browser.contexts) != 1:
        raise StudioError(
            "BROWSER_CONTEXT_AMBIGUOUS", "Pontosan egy Chrome böngészőkörnyezet szükséges."
        )
    page = browser.contexts[0].new_page()
    page.bring_to_front()
    try:
        adapter = Studio(page, meta, result)
        if mode == "thumbnail":
            result["step"] = "open-video"
            adapter.open_details()
        else:
            adapter.run()
        if mode == "settings":
            result.update(status="success", step="settings")
            return
        adapter.prepare_thumbnail()
        if mode == "all":
            page.bring_to_front()
            print(
                "Az Ask Studio promptja kitöltve, nincs elküldve. A Chrome-lap nyitva marad; innen te veszed át.",
                file=sys.stderr,
                flush=True,
            )
    except (Error, AssertionError) as exc:
        if urlparse(page.url).netloc != urlparse(ORIGIN).netloc:
            raise StudioError("LOGIN_REQUIRED", LOGIN_HELP) from exc
        raise StudioError(
            "UI_NOT_VERIFIABLE",
            "A Studio UI vagy mentése nem igazolható; ellenőrizd a nyitva hagyott Studio-lapot.",
        ) from exc


def execute(args, result):
    meta = read_meta(args.meta.expanduser().resolve()) if args.command == "studio" else None
    if meta:
        result["videoId"] = meta["videoId"]
    try:
        from playwright.sync_api import Error, sync_playwright
    except ImportError as exc:
        raise StudioError(
            "DEPENDENCY_MISSING", "Telepítsd a requirements.txt függőségeit a README szerint."
        ) from exc
    if args.command == "studio":
        endpoint = cdp_endpoint(args.cdp_endpoint)
        lock_key = pathlib.Path("/tmp") / (
            "youtube-cdp-" + hashlib.sha256(endpoint.encode()).hexdigest()
        )
        with profile_lock(lock_key), sync_playwright() as playwright:
            execute_connected(playwright, endpoint, meta, result, mode=args.mode)
        return
    profile = profile_path(args.profile)
    with profile_lock(profile), sync_playwright() as playwright:
        if not profile.exists() and args.command == "studio":
            raise StudioError("LOGIN_REQUIRED", LOGIN_HELP)
        profile.mkdir(parents=True, mode=0o700, exist_ok=True)
        profile.chmod(0o700)
        try:
            context = playwright.chromium.launch_persistent_context(
                str(profile),
                headless=False,
                locale="en-US",
                timeout=30000,
                args=["--disable-dev-shm-usage"],
            )
        except Error as exc:
            raise StudioError(
                "BROWSER_START_FAILED",
                "A böngésző nem indult. Telepítsd a Chromiumot; zárd be a profilt használó böngészőt.",
            ) from exc
        try:
            page = context.pages[0] if context.pages else context.new_page()
            if args.command == "login":
                page.goto(f"{ORIGIN}/?hl=en", wait_until="domcontentloaded", timeout=30000)
                print(
                    "Jelentkezz be kézzel, majd zárd be a böngészőablakot (legfeljebb 10 perc).",
                    file=sys.stderr,
                )
                # No input(), password access, page dumps, or authentication screenshots.
                context.wait_for_event("close", timeout=600000)
                result.update(status="success", step="login-window-closed", sessionVerified=False)
        except (Error, AssertionError) as exc:
            # A login redirect can occur while an expected Studio component is awaited.
            if args.command == "studio" and urlparse(page.url).netloc != urlparse(ORIGIN).netloc:
                raise StudioError("LOGIN_REQUIRED", LOGIN_HELP) from exc
            raise StudioError(
                "UI_NOT_VERIFIABLE",
                "A Studio UI vagy mentése nem igazolható a timeouton belül; ellenőrizd kézzel a jelzett lépést.",
            ) from exc
        finally:
            context.close()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    for command in ("login", "studio"):
        child = sub.add_parser(command)
        if command == "studio":
            child.add_argument("meta", type=pathlib.Path)
            child.add_argument("--mode", choices=("all", "thumbnail", "settings"), default="all")
            child.add_argument(
                "--cdp-endpoint", default=os.environ.get("YOUTUBE_STUDIO_CDP_ENDPOINT", "auto")
            )
        else:
            child.add_argument("--profile", default=str(PROFILE))
    args = parser.parse_args(argv)
    result = {
        "status": "error",
        "step": "input",
        "steps": {
            "madeForKids": "pending",
            "ageRestriction": "pending",
            "paidPromotion": "pending",
            "aiUse": "pending",
            "language": "pending",
        },
    }
    try:
        execute(args, result)
        code = 0
    except Exception as exc:
        # Keep stdout a single safe JSON response even for browser closure/assertion failures.
        known = isinstance(exc, (StudioError, OSError))
        message = (
            str(exc) if known else "Váratlan böngészőhiba; ellenőrizd kézzel a jelzett lépést."
        )
        result.update(
            status="error",
            code=getattr(exc, "code", "LOCAL_ERROR" if known else "AUTOMATION_FAILED"),
            message=message,
        )
        result["partialSuccess"] = "saved" in result["steps"].values()
        result["uncertainSteps"] = [
            s for s, state in result["steps"].items() if state == "save-unverified"
        ]
        if result["uncertainSteps"]:
            result["status"] = "unknown"
        print(message, file=sys.stderr)
        code = 2 if result["step"] == "input" else 1
    print(json.dumps(result, ensure_ascii=False))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
