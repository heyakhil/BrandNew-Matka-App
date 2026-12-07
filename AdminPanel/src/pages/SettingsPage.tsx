import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api, type AdminSettings } from "../api";
import {
  AmPmTimeInput,
  Button,
  Input,
  Textarea,
  ToggleSwitch,
} from "../components/atoms";
import { Panel, RichTextEditor } from "../components/molecules";
import type { ActionProps } from "../navigation";

function normalizeSettingsState(rows: AdminSettings): AdminSettings {
  return {
    ...rows,
    whatsappNumber: rows.whatsappNumber ?? "",
    telegramLink: rows.telegramLink ?? "",
    withdrawTerms: rows.withdrawTerms ?? "",
    noticeTickerText: rows.noticeTickerText ?? "",
    noticeBoardHtml: rows.noticeBoardHtml ?? "",
    withdrawEnabled: rows.withdrawEnabled !== false,
    upiWithdrawEnabled: rows.upiWithdrawEnabled !== false,
    whatsappEnabled: rows.whatsappEnabled !== false,
    telegramEnabled: rows.telegramEnabled !== false,
    maintenanceMode: Boolean(rows.maintenanceMode),
  };
}

export function SettingsPage({ onChanged, onError }: ActionProps): ReactNode {
  const [settings, setSettings] = useState<AdminSettings | null>(null);

  useEffect(() => {
    let active = true;
    const loadSettings = async (): Promise<void> => {
      try {
        const rows = await api<AdminSettings>("/settings", { credentials: "omit" });
        if (active) {
          setSettings(normalizeSettingsState(rows));
        }
      } catch (cause) {
        if (active) onError(cause);
      }
    };
    void loadSettings();
    return () => {
      active = false;
    };
  }, [onError]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!settings) return;
    try {
      const updated = await api<AdminSettings>("/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          ...settings,
          whatsappNumber: settings.whatsappNumber ?? "",
          telegramLink: settings.telegramLink ?? "",
          withdrawTerms: settings.withdrawTerms ?? "",
          noticeTickerText: settings.noticeTickerText ?? "",
          noticeBoardHtml: settings.noticeBoardHtml ?? "",
        }),
      });
      setSettings(normalizeSettingsState(updated));
      onChanged("Application settings saved.");
    } catch (cause) {
      onError(cause);
    }
  };

  const setPaise = (
    field: "minDepositPaise" | "minWithdrawalPaise" | "maxWithdrawalPaise",
    value: string
  ): void =>
    setSettings((current) =>
      current ? { ...current, [field]: Math.round(Number(value) * 100) } : current
    );

  if (!settings) {
    return (
      <Panel title="General settings">
        <p>Loading…</p>
      </Panel>
    );
  }

  return (
    <Panel title="Funds, gifts, bonuses and referrals">
      <form className="formGrid settingsFormGrid" onSubmit={(event) => void submit(event)}>
        <Input
          label="Minimum deposit (₹)"
          type="number"
          min="1"
          value={settings.minDepositPaise / 100}
          onChange={(event) => setPaise("minDepositPaise", event.target.value)}
        />
        <Input
          label="Minimum withdrawal (₹)"
          type="number"
          min="1"
          value={settings.minWithdrawalPaise / 100}
          onChange={(event) => setPaise("minWithdrawalPaise", event.target.value)}
        />
        <Input
          label="Maximum withdrawal (₹)"
          type="number"
          min="1"
          value={settings.maxWithdrawalPaise / 100}
          onChange={(event) => setPaise("maxWithdrawalPaise", event.target.value)}
        />
        <AmPmTimeInput
          label="Withdrawal opens at"
          value={settings.withdrawalStart}
          onChange={(next) => setSettings({ ...settings, withdrawalStart: next })}
        />
        <AmPmTimeInput
          label="Withdrawal closes at"
          value={settings.withdrawalEnd}
          onChange={(next) => setSettings({ ...settings, withdrawalEnd: next })}
        />
        <Input
          label="First deposit bonus (%)"
          type="number"
          min="0"
          max="100"
          value={settings.firstDepositBonusPercent}
          onChange={(event) =>
            setSettings({
              ...settings,
              firstDepositBonusPercent: Number(event.target.value),
            })
          }
        />
        <Input
          label="WhatsApp number"
          type="tel"
          placeholder="e.g. 919876543210"
          value={settings.whatsappNumber ?? ""}
          onChange={(event) =>
            setSettings({ ...settings, whatsappNumber: event.target.value })
          }
        />
        <Input
          label="Telegram link"
          type="text"
          placeholder="https://t.me/RoyalClubMatka"
          value={settings.telegramLink ?? ""}
          onChange={(event) =>
            setSettings({ ...settings, telegramLink: event.target.value })
          }
        />
        <div className="fullSpanField">
          <Input
            label="Home Notice Ticker message"
            type="text"
            maxLength={500}
            placeholder="LIMIT : Minimum Bid ₹10 • Maximum Bid ₹10000 • RoyalClubMatka never asks for your OTP"
            value={settings.noticeTickerText ?? ""}
            onChange={(event) =>
              setSettings({ ...settings, noticeTickerText: event.target.value })
            }
          />
        </div>
        <div className="fullSpanField">
          <Textarea
            label="Withdraw Popup Terms & Conditions (one bullet per line)"
            rows={6}
            maxLength={2000}
            placeholder="Minimum Withdraw is 500/- Rs.&#10;Maximum Withdraw Is 50,000/- Rs."
            value={settings.withdrawTerms ?? ""}
            onChange={(event) =>
              setSettings({ ...settings, withdrawTerms: event.target.value })
            }
          />
        </div>
        <div className="fullSpanField">
          <RichTextEditor
            label="Notice Board / Rules & Regulations"
            value={settings.noticeBoardHtml ?? ""}
            onChange={(nextHtml) =>
              setSettings({ ...settings, noticeBoardHtml: nextHtml })
            }
          />
        </div>
        <fieldset className="settingsToggleSection">
          <legend>App Feature Controls</legend>
          <div className="settingsTogglesGrid">
            <ToggleSwitch
              label="Withdraw"
              description="Allow players to submit withdrawal requests in the app."
              checked={settings.withdrawEnabled}
              onChange={(next) =>
                setSettings({ ...settings, withdrawEnabled: next })
              }
            />
            <ToggleSwitch
              label="UPI Withdraw"
              description="Allow UPI as a withdrawal method in the app."
              checked={settings.upiWithdrawEnabled}
              onChange={(next) =>
                setSettings({ ...settings, upiWithdrawEnabled: next })
              }
            />
            <ToggleSwitch
              label="WhatsApp"
              description="Show WhatsApp support links and chat buttons in the app."
              checked={settings.whatsappEnabled}
              onChange={(next) =>
                setSettings({ ...settings, whatsappEnabled: next })
              }
            />
            <ToggleSwitch
              label="Telegram"
              description="Show Telegram channel link on the app home screen."
              checked={settings.telegramEnabled}
              onChange={(next) =>
                setSettings({ ...settings, telegramEnabled: next })
              }
            />
            <ToggleSwitch
              label="Maintenance Mode"
              description="Put the mobile app into maintenance mode for players."
              checked={settings.maintenanceMode}
              dangerWhenOn
              onChange={(next) =>
                setSettings({ ...settings, maintenanceMode: next })
              }
            />
          </div>
        </fieldset>
        <Button type="submit" className="primary">
          Save settings
        </Button>
      </form>
    </Panel>
  );
}
