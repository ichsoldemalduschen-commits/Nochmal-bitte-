"""Einrichten und Einstellungen."""

from __future__ import annotations

from typing import Any

import probatio as vol

from homeassistant.components import webhook
from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlowWithReload,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.network import NoURLAvailableError, get_url
from homeassistant.helpers.selector import ConversationAgentSelector

from .const import CONF_AGENT, CONF_WEBHOOK_ID, DOMAIN, STANDARD_AGENT


def adresse(hass: HomeAssistant, webhook_id: str) -> str:
    """Die Adresse für die App. Sie braucht https, deshalb zuerst die Home Assistant Cloud."""
    pfad = webhook.async_generate_path(webhook_id)
    if "cloud" in hass.config.components:
        from homeassistant.components import cloud  # noqa: PLC0415

        try:
            return cloud.async_remote_ui_url(hass) + pfad
        except cloud.CloudNotAvailable:
            pass
    try:
        return get_url(hass, allow_cloud=False, prefer_external=True) + pfad
    except NoURLAvailableError:
        return pfad


class GiselaConfigFlow(ConfigFlow, domain=DOMAIN):
    """Ein Klick, dann zeigt Home Assistant die Adresse für die App."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is None:
            return self.async_show_form(step_id="user")
        webhook_id = webhook.async_generate_id()
        return self.async_create_entry(
            title="Gisela",
            data={CONF_WEBHOOK_ID: webhook_id},
            description_placeholders={"adresse": adresse(self.hass, webhook_id)},
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> GiselaOptionsFlow:
        return GiselaOptionsFlow()


class GiselaOptionsFlow(OptionsFlowWithReload):
    """Mit wem Gisela spricht, dazu noch einmal die Adresse für die App."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema(
                {
                    vol.Required(
                        CONF_AGENT,
                        default=self.config_entry.options.get(CONF_AGENT, STANDARD_AGENT),
                    ): ConversationAgentSelector()
                }
            ),
            description_placeholders={
                "adresse": adresse(self.hass, self.config_entry.data[CONF_WEBHOOK_ID])
            },
        )
