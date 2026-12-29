"""Prüft die Integration ohne Home Assistant: der Kern echt, die Umgebung nachgebaut.

Aufruf: python -m unittest discover -s home-assistant/tests
"""

import asyncio
from datetime import date
import importlib
import json
from pathlib import Path
import sys
import types
import unittest

WURZEL = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WURZEL))


def modul(name, **inhalt):
    m = types.ModuleType(name)
    m.__path__ = []
    m.__dict__.update(inhalt)
    sys.modules[name] = m
    if "." in name:
        eltern, kind = name.rsplit(".", 1)
        setattr(sys.modules[eltern], kind, m)
    return m


class Speicher:
    platte = {}

    def __init__(self, hass, version, key, private=False):
        self.key = key

    def __class_getitem__(cls, _):
        return cls

    async def async_load(self):
        return json.loads(json.dumps(self.platte.get(self.key)))

    def async_delay_save(self, daten, _):
        self.platte[self.key] = daten()

    async def async_save(self, daten):
        self.platte[self.key] = daten

    async def async_remove(self):
        self.platte.pop(self.key, None)


class Ablauf:
    def __init_subclass__(cls, domain=None, **k):
        super().__init_subclass__(**k)

    def async_show_form(self, **k):
        return {"art": "form", **k}

    def async_create_entry(self, **k):
        return {"art": "eintrag", **k}


class CloudNotAvailable(Exception):
    pass


hooks, gefragt = {}, []


async def async_converse(hass, text, conversation_id, context, language=None, agent_id=None, extra_system_prompt=None):
    gefragt.append((text, agent_id, language, extra_system_prompt))
    if agent_id == "conversation.weg":
        raise ValueError("Agent not found")
    antwort = types.SimpleNamespace(speech={"plain": {"speech": "Licht ist an."}})
    return types.SimpleNamespace(response=antwort, conversation_id="g1")


def befehl(schema):
    def merken(f):
        f._ws = schema
        return f
    return merken


class Marke(str):
    def __new__(cls, name, default=None, **_):
        m = str.__new__(cls, name)
        m.default = default
        return m


modul("aiohttp", web=types.SimpleNamespace(Request=object, Response=object, json_response=lambda d: d))
modul("probatio", Required=Marke, Optional=Marke, Any=lambda *a: a, Schema=lambda d: d)
modul("homeassistant")
modul("homeassistant.core", HomeAssistant=object, callback=lambda f: f)
modul("homeassistant.config_entries", ConfigEntry=object, ConfigFlow=Ablauf, ConfigFlowResult=dict, OptionsFlowWithReload=Ablauf)
modul("homeassistant.util")
modul("homeassistant.util.dt", now=lambda: __import__("datetime").datetime(2026, 12, 28, 9))
modul("homeassistant.helpers")
modul("homeassistant.helpers.config_validation", config_entry_only_config_schema=lambda d: d)
modul("homeassistant.helpers.storage", Store=Speicher)
modul("homeassistant.helpers.selector", ConversationAgentSelector=lambda: "auswahl")
modul("homeassistant.helpers.network", NoURLAvailableError=type("N", (Exception,), {}), get_url=lambda h, **k: "http://haus.local")
modul("homeassistant.components")
modul("homeassistant.components.conversation", async_converse=async_converse)
modul("homeassistant.components.cloud", CloudNotAvailable=CloudNotAvailable, async_remote_ui_url=lambda h: h.fern())
modul("homeassistant.components.http", StaticPathConfig=lambda *a: a)
modul("homeassistant.components.frontend", add_extra_js_url=lambda h, u: h.skripte.add(u), remove_extra_js_url=lambda h, u: h.skripte.discard(u))
modul(
    "homeassistant.components.webhook",
    async_register=lambda h, d, n, i, f, local_only: hooks.__setitem__(i, (f, local_only)),
    async_unregister=lambda h, i: hooks.pop(i, None),
    async_generate_id=lambda: "geheim",
    async_generate_path=lambda i: f"/api/webhook/{i}",
)
modul(
    "homeassistant.components.websocket_api",
    websocket_command=befehl,
    async_response=lambda f: f,
    async_register_command=lambda h, f: h.befehle.__setitem__(f._ws["type"], f),
    event_message=lambda i, d: {"id": i, "event": d},
    ActiveConnection=object,
)

gisela = importlib.import_module("gisela")
ablauf = importlib.import_module("gisela.config_flow")
from gisela.kern import Kern  # noqa: E402

STAND = {
    "zeit": "2026-12-28T08:00:00Z",
    "tage": [
        {"datum": "2026-12-28", "plan": [{"id": "b1", "von": "10:00", "bis": "12:00", "titel": "Werkstatt"}]},
        {"datum": "2026-12-29", "plan": []},
    ],
    "projekte": [{"id": "p1", "name": "Garten"}],
    "listen": [{"id": "week", "name": "Wocheneinkauf"}],
    "aufgaben": [
        {"id": "t1", "projekt": "p1", "titel": "Hecke schneiden", "heute": True},
        {"id": "t2", "projekt": "p1", "titel": "Zaun streichen", "heute": False},
    ],
    "einkauf": [{"id": "c1", "liste": "week", "titel": "Milch"}],
}


def neuer_kern():
    k = Kern(heute=lambda: date(2026, 12, 28))
    k.abgleich({"v": 1, "stand": STAND})
    return k


class KernTest(unittest.TestCase):
    def test_weg_zum_handy_und_zurueck(self):
        k = neuer_kern()
        k.aendern("aufgabe_erledigt", ziel="t1")
        k.aendern("einkauf_neu", titel="Brot")
        sicht = k.ansicht()
        self.assertTrue(sicht["aufgaben"][0]["erledigt"])
        self.assertEqual([e["titel"] for e in sicht["einkauf"]], ["Milch", "Brot"])
        geholt = k.abgleich({"v": 1, "stand": STAND})["aenderungen"]
        self.assertEqual([a["art"] for a in geholt], ["aufgabe_erledigt", "einkauf_neu"])
        # Ohne Quittung kommt dasselbe noch einmal, mit Quittung nicht
        self.assertEqual(len(k.abgleich({"v": 1, "stand": STAND})["aenderungen"]), 2)
        self.assertEqual(k.abgleich({"v": 1, "quittung": [a["id"] for a in geholt]})["aenderungen"], [])
        self.assertEqual(k.stand["projekte"][0]["name"], "Garten")

    def test_unsinn_aendert_nichts(self):
        k = neuer_kern()
        for daten in (None, [], {"v": 2, "stand": {}}, "x"):
            self.assertFalse(k.abgleich(daten)["ok"])
        self.assertTrue(k.stand["aufgaben"])
        for art, ziel, titel in (("loeschen", "t1", ""), ("aufgabe_neu", "", "  "), ("aufgabe_erledigt", "", "")):
            with self.assertRaises(ValueError):
                k.aendern(art, ziel, titel)

    def test_saetze_ohne_ki(self):
        k = neuer_kern()
        self.assertEqual(k.satz("Setz bitte Eier, Mehl und Butter auf die Einkaufsliste."), "Eier, Mehl und Butter stehen auf dem Einkauf.")
        self.assertEqual([a["titel"] for a in k.aenderungen], ["Eier", "Mehl", "Butter"])
        self.assertEqual(k.satz("Käse auf die Einkaufsliste"), "Käse steht auf dem Einkauf.")
        self.assertEqual(k.satz("Was fehlt noch im Einkauf?"), "Es fehlt: Milch, Eier, Mehl, Butter und Käse.")
        self.assertEqual(k.satz("Gisela, was steht heute an?"), "Heute: 10:00 Werkstatt. Zu tun: Hecke schneiden.")
        self.assertEqual(k.satz("Was steht morgen an?"), "Morgen steht hier nichts Festes. Private Termine zeige ich nicht an.")
        self.assertEqual(k.satz("Hak Hecke schneiden ab"), "Hecke schneiden ist abgehakt.")
        self.assertEqual(k.satz("Die Milch ist gekauft"), "Milch ist abgehakt.")
        self.assertIn("Eingang", k.satz("Merk dir: Reifen wechseln"))
        self.assertEqual(k.aenderungen[-1]["titel"], "Reifen wechseln")
        for fremd in ("Mach das Licht in der Küche an", "Wie warm ist es draußen?", "Das Licht ist fertig", ""):
            self.assertIsNone(k.satz(fremd), fremd)

    def test_hinweis_nennt_den_tag(self):
        text = neuer_kern().hinweis()
        self.assertIn("Montag, der 28.12.2026", text)
        self.assertIn("Aufgabe heute: Hecke schneiden (Garten)", text)


    def test_saetze_die_leicht_verwechselt_werden(self):
        for frage in ("Was ist heute für ein Wetter?", "Was ist morgen für ein Datum?", "Was kostet heute der Einkauf?"):
            self.assertIsNone(neuer_kern().satz(frage), frage)
        for satz in ("Aufgabe Hecke schneiden ist erledigt", "Aufgabe Hecke schneiden erledigt", "Ich habe Hecke schneiden erledigt"):
            k = neuer_kern()
            self.assertEqual(k.satz(satz), "Hecke schneiden ist abgehakt.", satz)
            self.assertEqual([a["art"] for a in k.aenderungen], ["aufgabe_erledigt"], satz)
        k = neuer_kern()
        self.assertIn("finde ich nicht", k.satz("Aufgabe Mond streichen ist erledigt"))
        self.assertEqual(k.aenderungen, [])
        self.assertIn("ohne Wecker", k.satz("Erinnere mich morgen an den Reifen"))
        self.assertIn("Notiert.", k.satz("Neue Aufgabe: prüfen, ob alles fertig ist"))


class Haus:
    def __init__(self, cloud=True):
        self.skripte, self.befehle, self.pfade, self.data = set(), {}, [], {}
        self.eintrag = types.SimpleNamespace(data={"webhook_id": "geheim"}, options={}, runtime_data=None)
        self.config_entries = types.SimpleNamespace(async_loaded_entries=lambda d: [self.eintrag] if self.eintrag.runtime_data else [])
        self.config = types.SimpleNamespace(components={"cloud"} if cloud else set())
        self.http = types.SimpleNamespace(async_register_static_paths=self._pfade)
        self.mit_fern = cloud

    async def _pfade(self, p):
        self.pfade += p

    def fern(self):
        if not self.mit_fern:
            raise CloudNotAvailable
        return "https://haus.example"


class Leitung:
    def __init__(self):
        self.subscriptions, self.post = {}, []

    def send_message(self, m):
        self.post.append(m)

    def send_result(self, i, d=None):
        self.post.append({"id": i, "ok": d})

    def send_error(self, i, code, text):
        self.post.append({"id": i, "fehler": code})

    def context(self, msg):
        return None


def anfrage(daten):
    async def text():
        return daten if isinstance(daten, str) else json.dumps(daten)
    return types.SimpleNamespace(text=text)


class IntegrationTest(unittest.TestCase):
    def test_ganzer_ablauf(self):
        async def lauf():
            Speicher.platte.clear()
            haus, leitung = Haus(), Leitung()
            await gisela.async_setup(haus, {})
            self.assertTrue(Path(haus.pfade[0][1]).name.endswith(".js"))
            haus.befehle["gisela/abo"](haus, leitung, {"id": 1})
            self.assertEqual(leitung.post[-1]["fehler"], "not_ready")
            await gisela.async_setup_entry(haus, haus.eintrag)
            handy, nur_zuhause = hooks["geheim"]
            self.assertFalse(nur_zuhause)
            self.assertTrue((await handy(haus, "geheim", anfrage({"v": 1, "stand": STAND})))["ok"])
            self.assertFalse((await handy(haus, "geheim", anfrage("kaputt")))["ok"])
            haus.befehle["gisela/abo"](haus, leitung, {"id": 2})
            self.assertEqual(leitung.post[-1]["event"]["aufgaben"][0]["titel"], "Hecke schneiden")
            haus.befehle["gisela/aendern"](haus, leitung, {"id": 3, "art": "aufgabe_erledigt", "ziel": "t1", "titel": "", "projekt": ""})
            self.assertTrue(any(p.get("event", {}).get("wartend") == 1 for p in leitung.post))
            haus.befehle["gisela/aendern"](haus, leitung, {"id": 4, "art": "x", "ziel": "", "titel": "", "projekt": ""})
            self.assertEqual(leitung.post[-1]["fehler"], "invalid")
            await haus.befehle["gisela/frage"](haus, leitung, {"id": 5, "text": "Brot auf die Einkaufsliste"})
            self.assertEqual((leitung.post[-1]["ok"]["antwort"], gefragt), ("Brot steht auf dem Einkauf.", []))
            await haus.befehle["gisela/frage"](haus, leitung, {"id": 6, "text": "Mach Licht an"})
            self.assertEqual(leitung.post[-1]["ok"], {"antwort": "Licht ist an.", "gespraech": "g1"})
            self.assertEqual(gefragt[0][1:3], ("conversation.home_assistant", "de"))
            haus.eintrag.options = {"agent": "conversation.weg"}
            await haus.befehle["gisela/frage"](haus, leitung, {"id": 7, "text": "Mach Licht an"})
            self.assertIn("fehlt", leitung.post[-1]["ok"]["antwort"])
            # Einstellungen geändert: die offene Karte bekommt weiter alles mit
            await gisela.async_unload_entry(haus, haus.eintrag)
            await gisela.async_setup_entry(haus, haus.eintrag)
            leitung.post.clear()
            haus.befehle["gisela/aendern"](haus, leitung, {"id": 8, "art": "aufgabe_offen", "ziel": "t1", "titel": "", "projekt": ""})
            self.assertTrue(any(p.get("event", {}).get("wartend") == 3 for p in leitung.post))
            leitung.subscriptions[2]()
            self.assertEqual(haus.data["gisela"], set())
            # Nach einem Neustart ist alles noch da, nach dem Entfernen nichts mehr
            await gisela.async_unload_entry(haus, haus.eintrag)
            self.assertEqual((hooks, haus.skripte), ({}, set()))
            await gisela.async_setup_entry(haus, haus.eintrag)
            self.assertEqual(len(haus.eintrag.runtime_data.kern.aenderungen), 3)
            await gisela.async_unload_entry(haus, haus.eintrag)
            await gisela.async_remove_entry(haus, haus.eintrag)
            self.assertEqual(Speicher.platte, {})
        asyncio.run(lauf())

    def test_einrichten_zeigt_https_adresse(self):
        async def lauf():
            f = ablauf.GiselaConfigFlow()
            f.hass = Haus()
            self.assertEqual((await f.async_step_user())["art"], "form")
            fertig = await f.async_step_user({})
            self.assertEqual(fertig["description_placeholders"]["adresse"], "https://haus.example/api/webhook/geheim")
            self.assertEqual(ablauf.adresse(Haus(cloud=False), "x"), "http://haus.local/api/webhook/x")
            o = f.async_get_options_flow(None)
            o.hass, o.config_entry = f.hass, f.hass.eintrag
            self.assertIn("geheim", (await o.async_step_init())["description_placeholders"]["adresse"])
        asyncio.run(lauf())


if __name__ == "__main__":
    unittest.main()
