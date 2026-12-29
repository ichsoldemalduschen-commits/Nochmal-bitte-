"""Gisela am Wandtablet: Karte, Verbindung zum Handy und Gespräch in einer Integration."""

from __future__ import annotations

from collections.abc import Callable
import json
from pathlib import Path
from typing import Any

from aiohttp import web
import probatio as vol

from homeassistant.components import conversation, webhook, websocket_api
from homeassistant.components.frontend import add_extra_js_url, remove_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    CONF_AGENT,
    CONF_WEBHOOK_ID,
    DOMAIN,
    KARTE_URL,
    STANDARD_AGENT,
    VERSION,
)
from .kern import Kern

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
MAX_BYTES = 2_000_000
SKRIPT = f"{KARTE_URL}?v={VERSION}"


class Zentrale:
    """Hält den Kern, speichert ihn und sagt allen offenen Karten Bescheid.

    Die Karten hängen an Home Assistant und nicht an dieser Zentrale: Beim Ändern der Einstellungen
    wird sie neu angelegt, und offene Karten sollen danach weiter alles mitbekommen.
    """

    def __init__(self, hass: HomeAssistant, gespeichert: dict[str, Any] | None) -> None:
        self._speicher: Store[dict[str, Any]] = Store(hass, 1, DOMAIN, private=True)
        self._karten = _karten(hass)
        self.kern = Kern(gespeichert, self._geaendert, lambda: dt_util.now().date())

    @callback
    def _geaendert(self) -> None:
        self._speicher.async_delay_save(self.kern.speicherbar, 1)
        self.melden()

    @callback
    def melden(self) -> None:
        for karte in list(self._karten):
            karte(self.kern)

    async def sichern(self) -> None:
        await self._speicher.async_save(self.kern.speicherbar())


def _karten(hass: HomeAssistant) -> set[Callable[[Kern], None]]:
    return hass.data.setdefault(DOMAIN, set())


async def async_setup(hass: HomeAssistant, config: dict[str, Any]) -> bool:
    """Einmal je Start: Karte ausliefern, Befehle der Karte anmelden."""
    await hass.http.async_register_static_paths(
        [StaticPathConfig(KARTE_URL, str(Path(__file__).parent / "gisela-karte.js"), False)]
    )
    websocket_api.async_register_command(hass, ws_abo)
    websocket_api.async_register_command(hass, ws_aendern)
    websocket_api.async_register_command(hass, ws_frage)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Verbindung zum Handy öffnen."""
    gespeichert = await Store(hass, 1, DOMAIN, private=True).async_load()
    entry.runtime_data = Zentrale(hass, gespeichert)
    webhook.async_register(
        hass, DOMAIN, "Gisela", entry.data[CONF_WEBHOOK_ID], _handy, local_only=False
    )
    add_extra_js_url(hass, SKRIPT)
    entry.runtime_data.melden()
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Verbindung zum Handy schließen."""
    webhook.async_unregister(hass, entry.data[CONF_WEBHOOK_ID])
    remove_extra_js_url(hass, SKRIPT)
    await entry.runtime_data.sichern()
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Beim Entfernen bleibt nichts vom Handy liegen."""
    await Store(hass, 1, DOMAIN, private=True).async_remove()


def _zentrale(hass: HomeAssistant) -> Zentrale | None:
    eintraege = hass.config_entries.async_loaded_entries(DOMAIN)
    return eintraege[0].runtime_data if eintraege else None


async def _handy(hass: HomeAssistant, webhook_id: str, request: web.Request) -> web.Response:
    """Das Handy schickt seinen Stand; zurück kommt, was am Tablet geändert wurde."""
    zentrale = _zentrale(hass)
    text = await request.text()
    if zentrale is None or len(text) > MAX_BYTES:
        return web.json_response({"ok": False, "v": 1, "aenderungen": []})
    try:
        daten = json.loads(text)
    except ValueError:
        daten = None
    return web.json_response(zentrale.kern.abgleich(daten))


@websocket_api.websocket_command({vol.Required("type"): "gisela/abo"})
@callback
def ws_abo(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Die Karte bekommt den Stand jetzt und bei jeder Änderung."""
    if (zentrale := _zentrale(hass)) is None:
        connection.send_error(msg["id"], "not_ready", "Gisela ist noch nicht eingerichtet")
        return

    @callback
    def schicken(kern: Kern) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], kern.ansicht()))

    karten = _karten(hass)
    karten.add(schicken)
    connection.subscriptions[msg["id"]] = lambda: karten.discard(schicken)
    connection.send_result(msg["id"])
    schicken(zentrale.kern)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "gisela/aendern",
        vol.Required("art"): str,
        vol.Optional("ziel", default=""): str,
        vol.Optional("titel", default=""): str,
        vol.Optional("projekt", default=""): str,
    }
)
@callback
def ws_aendern(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Abhaken oder etwas Neues aufschreiben."""
    if (zentrale := _zentrale(hass)) is None:
        connection.send_error(msg["id"], "not_ready", "Gisela ist noch nicht eingerichtet")
        return
    try:
        zentrale.kern.aendern(msg["art"], msg["ziel"], msg["titel"], msg["projekt"])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "gisela/frage",
        vol.Required("text"): str,
        vol.Optional("gespraech"): vol.Any(str, None),
    }
)
@websocket_api.async_response
async def ws_frage(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Tag und Listen beantwortet Gisela selbst, alles andere der eingestellte Gesprächsagent."""
    if (zentrale := _zentrale(hass)) is None:
        connection.send_error(msg["id"], "not_ready", "Gisela ist noch nicht eingerichtet")
        return
    text = msg["text"].strip()[:1000]
    gespraech = msg.get("gespraech")
    try:
        antwort = zentrale.kern.satz(text)
    except ValueError as err:
        antwort = str(err)
    if antwort is None:
        eintrag = hass.config_entries.async_loaded_entries(DOMAIN)[0]
        try:
            ergebnis = await conversation.async_converse(
                hass,
                text,
                gespraech,
                connection.context(msg),
                language="de",
                agent_id=eintrag.options.get(CONF_AGENT) or STANDARD_AGENT,
                extra_system_prompt=zentrale.kern.hinweis(),
            )
        except ValueError:
            antwort = "Mein Gesprächspartner fehlt. Wähl ihn in den Einstellungen der Integration neu aus."
        else:
            antwort = ergebnis.response.speech.get("plain", {}).get("speech", "")
            gespraech = ergebnis.conversation_id
    connection.send_result(
        msg["id"],
        {"antwort": antwort or "Darauf habe ich gerade keine Antwort.", "gespraech": gespraech},
    )
