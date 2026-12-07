"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslations } from "next-intl";
import { Upload, Image as ImageIcon, X, Wifi, Copy, Check, ExternalLink, ShieldAlert, Terminal, RefreshCw, CheckCircle2, AlertCircle } from "lucide-react";
import QRCode from "qrcode";
import { cn } from "@/lib/utils";
import { updateSettings } from "@/app/actions/settings-actions";
import { setLocale } from "@/app/actions/locale-actions";
import { useSettings } from "@/contexts/settings-context";
import {
  applyThemeColorsToDocument,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_PRIMARY_COLOR,
} from "@/lib/theme";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

const settingsSchema = z.object({
  name: z.string().min(1, "Business name is required"),
  logoUrl: z
    .string()
    .refine(
      (val) =>
        val === "" ||
        (val.startsWith("/") && !val.startsWith("//")) ||
        /^https?:\/\/\S+$/i.test(val),
      "Invalid logo URL"
    )
    .optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Must be a valid hex color"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Must be a valid hex color"),
  currency: z.string().min(1).max(5),
  currencyDecimals: z.number().int().min(0).max(4),
  taxRate: z.number().min(0).max(100),
  taxName: z.string().min(1),
  receiptFooter: z.string().max(500),
  language: z.enum(["en", "fr", "ar"]),
  loyaltyEnabled: z.boolean().optional(),
  loyaltyEarnRate: z.number().min(0),
  loyaltyRedeemValue: z.number().min(1),
  lowStockThreshold: z.number().int().min(0),
  wifiAccessEnabled: z.boolean().optional(),
  wifiNetworkUrl: z.string().optional(),
  storageProvider: z.string().default("local"),
  storageRegion: z.string().default(""),
  storageBucket: z.string().default(""),
  storageEndpoint: z.string().default(""),
  storageAccessKey: z.string().default(""),
  storageSecretKey: z.string().default(""),
  storagePublicUrl: z.string().default(""),
});

type SettingsFormValues = {
  name: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  currency: string;
  currencyDecimals: number;
  taxRate: number;
  taxName: string;
  receiptFooter: string;
  language: "en" | "fr" | "ar";
  loyaltyEnabled?: boolean;
  loyaltyEarnRate: number;
  loyaltyRedeemValue: number;
  lowStockThreshold: number;
  wifiAccessEnabled?: boolean;
  wifiNetworkUrl: string;
  storageProvider: string;
  storageRegion: string;
  storageBucket: string;
  storageEndpoint: string;
  storageAccessKey: string;
  storageSecretKey: string;
  storagePublicUrl: string;
};

interface Props {
  settings: {
    name: string;
    logoUrl: string | null;
    primaryColor: string;
    accentColor: string;
    currency: string;
    currencyDecimals: number;
    taxRate: { toString(): string };
    taxName: string;
    receiptFooter: string;
    language: string;
    loyaltyEnabled: boolean;
    loyaltyEarnRate: { toString(): string };
    loyaltyRedeemValue: { toString(): string };
    lowStockThreshold: number;
    wifiAccessEnabled?: boolean;
    wifiNetworkUrl?: string | null;
    storageProvider: string;
    storageRegion: string | null;
    storageBucket: string | null;
    storageEndpoint: string | null;
    storageAccessKey: string | null;
    hasStorageSecretKey: boolean;
    storagePublicUrl: string | null;
  };
}

export function SettingsForm({ settings }: Props) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const tp = useTranslations("products");
  const router = useRouter();
  const { refetch: refetchSettings } = useSettings();
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(settings.logoUrl ?? null);
  const [detectedWifiUrl, setDetectedWifiUrl] = useState("");
  const [wifiCandidates, setWifiCandidates] = useState<string[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedWifiUrl, setCopiedWifiUrl] = useState(false);
  const [copiedFirewallCmd, setCopiedFirewallCmd] = useState(false);
  const [wifiTestStatus, setWifiTestStatus] = useState<{
    state: "idle" | "testing" | "ok" | "warn" | "error";
    message?: string;
  }>({ state: "idle" });

  const initialLang: "en" | "fr" | "ar" =
    settings.language === "ar" || settings.language === "fr" ? settings.language : "en";

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<SettingsFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(settingsSchema) as any,
    defaultValues: {
      name: settings.name,
      logoUrl: settings.logoUrl ?? "",
      primaryColor: settings.primaryColor,
      accentColor: settings.accentColor,
      currency: settings.currency,
      currencyDecimals: settings.currencyDecimals,
      taxRate: parseFloat(settings.taxRate.toString()) * 100,
      taxName: settings.taxName,
      receiptFooter: settings.receiptFooter,
      language: initialLang,
      loyaltyEnabled: settings.loyaltyEnabled,
      loyaltyEarnRate: parseFloat(settings.loyaltyEarnRate.toString()),
      loyaltyRedeemValue: parseFloat(settings.loyaltyRedeemValue.toString()),
      lowStockThreshold: settings.lowStockThreshold,
      wifiAccessEnabled: settings.wifiAccessEnabled ?? false,
      wifiNetworkUrl: settings.wifiNetworkUrl ?? "",
      storageProvider: settings.storageProvider,
      storageRegion: settings.storageRegion ?? "",
      storageBucket: settings.storageBucket ?? "",
      storageEndpoint: settings.storageEndpoint ?? "",
      storageAccessKey: settings.storageAccessKey ?? "",
      storageSecretKey: "",
      storagePublicUrl: settings.storagePublicUrl ?? "",
    },
  });

  const storageProvider = watch("storageProvider");
  const currencySymbol = watch("currency") || settings.currency || "$";
  const primaryColorValue = watch("primaryColor") || DEFAULT_PRIMARY_COLOR;
  const accentColorValue = watch("accentColor") || DEFAULT_ACCENT_COLOR;
  const wifiAccessEnabled = Boolean(watch("wifiAccessEnabled"));
  const wifiNetworkUrl = watch("wifiNetworkUrl") || "";
  const effectiveWifiUrl = (wifiNetworkUrl.trim() || detectedWifiUrl || "").replace(/\/+$/, "");

  useEffect(() => {
    let active = true;
    fetch("/api/network/info")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.detectedUrl) {
          setDetectedWifiUrl(data.detectedUrl);
          if (!settings.wifiNetworkUrl) {
            setValue("wifiNetworkUrl", data.detectedUrl, { shouldDirty: false });
          }
        }
        if (Array.isArray(data.candidates)) {
          setWifiCandidates(data.candidates);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [settings.wifiNetworkUrl, setValue]);

  useEffect(() => {
    if (!wifiAccessEnabled || !/^https?:\/\/\S+$/i.test(effectiveWifiUrl)) {
      setQrDataUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(effectiveWifiUrl, {
      width: 220,
      margin: 2,
      color: { dark: "#0f2044", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [wifiAccessEnabled, effectiveWifiUrl]);

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        setValue("logoUrl", data.url, { shouldValidate: true, shouldDirty: true });
        clearErrors("logoUrl");
        setLogoPreview(data.url);
      } else {
        toast.error(data.error ?? tp("upload_failed"));
      }
    } catch {
      toast.error(tp("upload_failed"));
    } finally {
      setLogoUploading(false);
    }
  }

  function handleRemoveLogo() {
    setValue("logoUrl", "", { shouldValidate: true, shouldDirty: true });
    clearErrors("logoUrl");
    setLogoPreview(null);
  }

  async function onSubmit(values: SettingsFormValues) {
    const fd = new FormData();
    Object.entries(values).forEach(([k, v]) => fd.append(k, String(v ?? "")));
    fd.set("loyaltyEnabled", values.loyaltyEnabled ? "true" : "false");
    fd.set("wifiAccessEnabled", values.wifiAccessEnabled ? "true" : "false");
    try {
      await updateSettings(fd);
      await setLocale(values.language);
      await refetchSettings();
      applyThemeColorsToDocument(values.primaryColor, values.accentColor);
      toast.success(t("save_success"));
      router.refresh();
    } catch {
      toast.error(t("save_failed"));
    }
  }

  function field(
    label: string,
    name: keyof SettingsFormValues,
    props?: React.InputHTMLAttributes<HTMLInputElement>
  ) {
    const isNum = props?.type === "number";
    return (
      <div className="space-y-1.5">
        <label className="text-sm font-medium">{label}</label>
        <input
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          {...register(name as any, isNum ? { valueAsNumber: true } : undefined)}
          {...props}
          className={cn(
            "border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-10 w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
            errors[name] && "border-destructive"
          )}
        />
        {errors[name] && (
          <p className="text-xs text-destructive">{String(errors[name]?.message)}</p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
      {/* Business */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold border-b pb-2">{t("business")}</h2>
        {field(t("business_name"), "name", { placeholder: "My Store" })}

        {/* Logo upload */}
        <div className="space-y-2">
          <label className="text-sm font-medium">{t("business_logo")}</label>
          <div className="flex items-center gap-3">
            {logoPreview ? (
              <div className="relative shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoPreview}
                  alt={t("business_logo")}
                  className="h-16 w-16 rounded-md border bg-white object-contain p-1"
                />
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  title={tp("remove_image")}
                  aria-label={tp("remove_image")}
                  className="absolute -top-1.5 -end-1.5 flex h-5 w-5 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-destructive"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border bg-muted">
                <ImageIcon className="h-6 w-6 text-muted-foreground" />
              </div>
            )}
            <div className="flex-1 space-y-1">
              <label
                htmlFor="logo-upload"
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent transition-colors",
                  logoUploading && "pointer-events-none opacity-50"
                )}
              >
                <Upload className="h-4 w-4" />
                {logoUploading ? tp("uploading") : t("upload_logo")}
                <input
                  id="logo-upload"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handleLogoUpload}
                />
              </label>
              <p className="text-xs text-muted-foreground">{t("logo_receipt_hint")}</p>
            </div>
          </div>
          <input type="hidden" {...register("logoUrl")} />
          {errors.logoUrl && (
            <p className="text-xs text-destructive">{String(errors.logoUrl.message)}</p>
          )}
        </div>
      </section>

      {/* Appearance */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b pb-2">
          <h2 className="text-base font-semibold">{t("appearance")}</h2>
          <button
            type="button"
            onClick={() => {
              setValue("primaryColor", DEFAULT_PRIMARY_COLOR, { shouldValidate: true, shouldDirty: true });
              setValue("accentColor", DEFAULT_ACCENT_COLOR, { shouldValidate: true, shouldDirty: true });
              clearErrors(["primaryColor", "accentColor"]);
            }}
            className="text-xs text-muted-foreground hover:text-primary transition-colors"
          >
            {t("reset_colors")}
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("primary_color")}</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label={t("primary_color")}
                value={/^#[0-9a-fA-F]{6}$/.test(primaryColorValue) ? primaryColorValue : DEFAULT_PRIMARY_COLOR}
                onChange={(e) => {
                  setValue("primaryColor", e.target.value, { shouldValidate: true, shouldDirty: true });
                  clearErrors("primaryColor");
                }}
                className="h-10 w-14 shrink-0 cursor-pointer rounded-md border border-input bg-background p-1"
              />
              <input
                type="text"
                {...register("primaryColor")}
                placeholder="#0f2044"
                className={cn(
                  "border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-10 w-full rounded-md border px-3 py-2 font-mono text-sm uppercase outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                  errors.primaryColor && "border-destructive"
                )}
              />
            </div>
            {errors.primaryColor && (
              <p className="text-xs text-destructive">{String(errors.primaryColor.message)}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("accent_color")}</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label={t("accent_color")}
                value={/^#[0-9a-fA-F]{6}$/.test(accentColorValue) ? accentColorValue : DEFAULT_ACCENT_COLOR}
                onChange={(e) => {
                  setValue("accentColor", e.target.value, { shouldValidate: true, shouldDirty: true });
                  clearErrors("accentColor");
                }}
                className="h-10 w-14 shrink-0 cursor-pointer rounded-md border border-input bg-background p-1"
              />
              <input
                type="text"
                {...register("accentColor")}
                placeholder="#f5c518"
                className={cn(
                  "border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-10 w-full rounded-md border px-3 py-2 font-mono text-sm uppercase outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                  errors.accentColor && "border-destructive"
                )}
              />
            </div>
            {errors.accentColor && (
              <p className="text-xs text-destructive">{String(errors.accentColor.message)}</p>
            )}
          </div>
        </div>
      </section>

      {/* Currency & Tax */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold border-b pb-2">{t("currency_tax")}</h2>
        <div className="grid grid-cols-2 gap-4">
          {field(t("currency_symbol"), "currency", { placeholder: "$" })}
          {field(t("decimal_places"), "currencyDecimals", { type: "number", min: "0", max: "4" })}
        </div>
        <div className="grid grid-cols-2 gap-4">
          {field(t("tax_rate"), "taxRate", { type: "number", step: "0.01", min: "0", max: "100" })}
          {field(t("tax_name"), "taxName", { placeholder: "VAT" })}
        </div>
      </section>

      {/* Receipt */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold border-b pb-2">{t("receipt")}</h2>
        {field(t("footer_text"), "receiptFooter", { placeholder: t("footer_placeholder") })}
      </section>

      {/* Language — restricted to en, fr, ar */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold border-b pb-2">{t("language")}</h2>
        <div className="space-y-1.5">
          <label className="text-sm font-medium">{t("language")}</label>
          <select
            {...register("language")}
            className="border-input bg-background ring-offset-background focus-visible:ring-ring flex h-10 w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <option value="en">English</option>
            <option value="fr">Français (French)</option>
            <option value="ar">العربية (Arabic)</option>
          </select>
        </div>
      </section>

      {/* Loyalty */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold border-b pb-2">{t("loyalty")}</h2>
        <div className="flex items-center justify-between rounded-lg border p-4">
          <div>
            <p className="text-sm font-medium">{t("enable_loyalty")}</p>
            <p className="text-xs text-muted-foreground">{t("enable_loyalty_desc")}</p>
          </div>
          <input
            type="checkbox"
            {...register("loyaltyEnabled")}
            className="h-4 w-4 rounded border-input accent-primary cursor-pointer"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          {field(t("earn_rate", { symbol: currencySymbol }), "loyaltyEarnRate", { type: "number", step: "0.01", min: "0", placeholder: "1" })}
          {field(t("redeem_rate", { symbol: currencySymbol }), "loyaltyRedeemValue", { type: "number", step: "1", min: "1", placeholder: "100" })}
        </div>
        <p className="text-xs text-muted-foreground">
          {t("loyalty_example", { symbol: currencySymbol })}
        </p>
      </section>

      {/* Inventory */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold border-b pb-2">{t("inventory")}</h2>
        {field(t("low_stock_threshold"), "lowStockThreshold", { type: "number", min: "0", step: "1", placeholder: "5" })}
        <p className="text-xs text-muted-foreground">{t("low_stock_desc")}</p>

        <div className="rounded-lg border border-dashed p-4 space-y-3 opacity-80">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-medium">{t("low_stock_alerts")}</h3>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
              {t("coming_v03")}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("low_stock_alerts_desc")}
          </p>
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <input
              type="email"
              disabled
              placeholder="alert@example.com"
              className="flex-1 h-9 w-full rounded-md border border-input bg-muted px-3 text-sm text-muted-foreground cursor-not-allowed"
            />
            <label className="flex items-center gap-2 cursor-not-allowed opacity-60 shrink-0">
              <input type="checkbox" disabled className="accent-primary" />
              <span className="text-sm">{tc("enabled")}</span>
            </label>
          </div>
        </div>
      </section>

      {/* Shop Wi-Fi LAN Access */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-base font-semibold border-b pb-2">
          <Wifi className="h-4 w-4 text-primary" />
          {t("wifi_access")}
        </h2>

        <label className="flex items-center justify-between rounded-lg border p-4 cursor-pointer hover:bg-muted/30 transition-colors">
          <div>
            <p className="text-sm font-medium">{t("enable_wifi_access")}</p>
            <p className="text-xs text-muted-foreground">{t("enable_wifi_access_desc")}</p>
          </div>
          <input
            type="checkbox"
            {...register("wifiAccessEnabled")}
            className="h-4 w-4 rounded border-input accent-primary cursor-pointer"
          />
        </label>

        <div className="space-y-2">
          <label className="text-sm font-medium">{t("wifi_network_url")}</label>
          <div className="flex gap-2">
            <input
              {...register("wifiNetworkUrl")}
              type="url"
              dir="ltr"
              placeholder={detectedWifiUrl || "http://192.168.100.8:3000"}
              className="border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-10 flex-1 rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-offset-2 font-mono"
            />
            {effectiveWifiUrl && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(effectiveWifiUrl);
                  setCopiedWifiUrl(true);
                  setTimeout(() => setCopiedWifiUrl(false), 2000);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-xs font-medium hover:bg-accent transition-colors shrink-0"
              >
                {copiedWifiUrl ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedWifiUrl ? t("wifi_copied") : t("wifi_copy")}
              </button>
            )}
          </div>
          {wifiCandidates.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs text-muted-foreground">{t("wifi_detected_ips")}:</span>
              {wifiCandidates.map((cand) => (
                <button
                  key={cand}
                  type="button"
                  onClick={() => setValue("wifiNetworkUrl", cand, { shouldDirty: true })}
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-mono transition-colors ${
                    wifiNetworkUrl === cand
                      ? "border-primary bg-primary/10 text-primary font-semibold"
                      : "hover:bg-accent text-muted-foreground"
                  }`}
                >
                  {cand}
                </button>
              ))}
            </div>
          )}
        </div>

        {wifiAccessEnabled && qrDataUrl && (
          <div className="rounded-xl border bg-muted/20 p-4 flex flex-col sm:flex-row items-center gap-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt="Shop Wi-Fi QR Code"
              className="h-44 w-44 rounded-xl border bg-white p-2 shadow-sm shrink-0"
            />
            <div className="space-y-2 text-center sm:text-start min-w-0">
              <p className="text-sm font-semibold">{t("wifi_qr_title")}</p>
              <p className="text-xs text-muted-foreground">{t("wifi_qr_desc")}</p>
              <p className="text-xs font-mono text-primary break-all" dir="ltr">
                {effectiveWifiUrl}
              </p>
              <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                <a
                  href={effectiveWifiUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {t("wifi_open_link")}
                </a>
              </div>
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                {t("wifi_save_hint")}
              </p>
            </div>
          </div>
        )}

        {wifiAccessEnabled && effectiveWifiUrl && (() => {
          let wifiPort = "3000";
          try {
            const parsed = new URL(effectiveWifiUrl);
            wifiPort = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
          } catch {
            wifiPort = "3000";
          }
          const firewallPsCommand = `New-NetFirewallRule -DisplayName "Naqla POS (Wi-Fi LAN ${wifiPort})" -Direction Inbound -Protocol TCP -LocalPort ${wifiPort} -Profile Private,Public -Action Allow`;
          const firewallNetshCommand = `netsh advfirewall firewall add rule name="Naqla POS (Wi-Fi LAN ${wifiPort})" dir=in action=allow protocol=TCP localport=${wifiPort} profile=private,public`;

          async function handleTestWifiConnection() {
            setWifiTestStatus({ state: "testing" });
            try {
              const infoRes = await fetch("/api/network/info", { cache: "no-store" });
              const info = infoRes.ok ? await infoRes.json() : null;
              if (!info?.wifiAccessEnabled) {
                setWifiTestStatus({
                  state: "warn",
                  message: t("wifi_test_not_saved"),
                });
                return;
              }
              const ctrl = new AbortController();
              const timer = setTimeout(() => ctrl.abort(), 4500);
              const pingRes = await fetch(`${effectiveWifiUrl}/api/ping`, {
                mode: "cors",
                cache: "no-store",
                signal: ctrl.signal,
              });
              clearTimeout(timer);
              const pingJson = pingRes.ok ? await pingRes.json().catch(() => null) : null;
              if (pingRes.ok && pingJson?.ok) {
                setWifiTestStatus({
                  state: "ok",
                  message: t("wifi_test_ok", { url: effectiveWifiUrl }),
                });
              } else {
                setWifiTestStatus({
                  state: "error",
                  message: t("wifi_test_failed", { url: effectiveWifiUrl }),
                });
              }
            } catch {
              setWifiTestStatus({
                state: "error",
                message: t("wifi_test_failed", { url: effectiveWifiUrl }),
              });
            }
          }

          return (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/20 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                    {t("wifi_firewall_guide_title")}
                  </h3>
                  <p className="text-xs text-amber-900/80 dark:text-amber-300/90 leading-relaxed">
                    {t("wifi_firewall_guide_desc", { port: wifiPort })}
                  </p>
                </div>
              </div>

              <ol className="list-decimal list-inside space-y-2 text-xs text-amber-950 dark:text-amber-100">
                <li>{t("wifi_firewall_step_1")}</li>
                <li>{t("wifi_firewall_step_2")}</li>
              </ol>

              <div className="rounded-lg border border-slate-700 bg-slate-950 text-slate-100 p-3 space-y-2" dir="ltr">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                    <Terminal className="h-3.5 w-3.5" />
                    PowerShell (Administrator)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(firewallPsCommand);
                      setCopiedFirewallCmd(true);
                      setTimeout(() => setCopiedFirewallCmd(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-100 transition-colors"
                  >
                    {copiedFirewallCmd ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedFirewallCmd ? t("wifi_copied") : t("wifi_copy_command")}
                  </button>
                </div>
                <pre className="text-xs font-mono text-emerald-300 whitespace-pre-wrap break-all select-all">
                  {firewallPsCommand}
                </pre>
                <details className="text-[11px] text-slate-400">
                  <summary className="cursor-pointer hover:text-slate-200">
                    {t("wifi_firewall_cmd_alt")}
                  </summary>
                  <pre className="mt-1.5 text-[11px] font-mono text-slate-300 whitespace-pre-wrap break-all select-all">
                    {firewallNetshCommand}
                  </pre>
                </details>
              </div>

              <p className="text-xs text-amber-900/90 dark:text-amber-300/90">
                3. {t("wifi_firewall_step_3")}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleTestWifiConnection}
                  disabled={wifiTestStatus.state === "testing"}
                  className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-accent transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${wifiTestStatus.state === "testing" ? "animate-spin" : ""}`} />
                  {wifiTestStatus.state === "testing" ? t("wifi_testing") : t("wifi_test_btn")}
                </button>

                {wifiTestStatus.state === "ok" && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {wifiTestStatus.message}
                  </span>
                )}
                {(wifiTestStatus.state === "warn" || wifiTestStatus.state === "error") && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {wifiTestStatus.message}
                  </span>
                )}
              </div>
            </div>
          );
        })()}
      </section>

      {/* Image Storage */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold border-b pb-2">{t("image_storage")}</h2>

        <div className="space-y-1.5">
          <label className="text-sm font-medium">{t("storage_provider")}</label>
          <select
            {...register("storageProvider")}
            className="border-input bg-background ring-offset-background focus-visible:ring-ring flex h-10 w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <option value="local">{t("storage_local")}</option>
            <option value="vercel_blob">Vercel Blob</option>
            <option value="cloudflare_r2">Cloudflare R2</option>
            <option value="s3">AWS S3</option>
          </select>
          <p className="text-xs text-muted-foreground">
            {t("storage_provider_desc")}
          </p>
        </div>

        {storageProvider === "local" && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800 p-4 text-sm text-amber-800 dark:text-amber-300">
            {t("storage_local_note")}
          </div>
        )}

        {storageProvider === "vercel_blob" && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950/20 dark:border-blue-800 p-4 space-y-2 text-sm">
            <p className="font-medium text-blue-800 dark:text-blue-300">{t("vercel_blob_setup")}</p>
            <p className="text-muted-foreground">
              {t("vercel_blob_desc")}
            </p>
          </div>
        )}

        {(storageProvider === "cloudflare_r2" || storageProvider === "s3") && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {field(t("bucket_name"), "storageBucket", { placeholder: "my-bucket" })}
              {field(
                t("region"),
                "storageRegion",
                { placeholder: storageProvider === "cloudflare_r2" ? "auto" : "us-east-1" }
              )}
            </div>
            {storageProvider === "cloudflare_r2" &&
              field(t("r2_endpoint"), "storageEndpoint", {
                placeholder: "https://<account-id>.r2.cloudflarestorage.com",
              })
            }
            {field(t("access_key_id"), "storageAccessKey", { placeholder: t("access_key_id"), autoComplete: "off" })}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">{t("secret_access_key")}</label>
              <input
                {...register("storageSecretKey")}
                type="password"
                autoComplete="new-password"
                placeholder={settings.hasStorageSecretKey ? t("secret_keep_placeholder") : t("secret_placeholder")}
                className="border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-10 w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              />
            </div>
            {field(t("public_url"), "storagePublicUrl", {
              placeholder: storageProvider === "cloudflare_r2"
                ? "https://pub-xxx.r2.dev"
                : "https://cdn.example.com",
              type: "url",
            })}
            <p className="text-xs text-amber-600 dark:text-amber-400">
              {t("credentials_warning")}
            </p>
          </div>
        )}
      </section>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={isSubmitting || logoUploading}
          className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex h-10 items-center rounded-md px-6 text-sm font-medium transition-colors disabled:opacity-50"
        >
          {isSubmitting ? t("saving") : t("save")}
        </button>
      </div>
    </form>
  );
}
