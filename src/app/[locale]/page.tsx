import { use } from "react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { HeroSection } from "@/components/hero-section";
import { ShareButton } from "@/components/share-button";
import { SentinelTerminal } from "@/components/sentinel-terminal";
import {
  getDefaultSocialImage,
  getLocaleFromSegment,
  getLocalizedAlternates,
} from "@/lib/seo";
import { toAbsoluteUrl } from "@/lib/site-url";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const currentLocale = getLocaleFromSegment(locale);
  const t = await getTranslations({
    locale: currentLocale,
    namespace: "metadata",
  });

  return {
    title: t("title"),
    description: t("description"),
    alternates: getLocalizedAlternates(),
    openGraph: {
      type: "website",
      title: t("title"),
      description: t("description"),
      locale: currentLocale === "fi" ? "fi_FI" : "en_US",
      url: toAbsoluteUrl(`/${currentLocale}`),
      images: [getDefaultSocialImage()],
    },
    twitter: {
      card: "summary_large_image",
      title: t("title"),
      description: t("description"),
      images: [getDefaultSocialImage().url],
    },
  };
}

export default function LocaleHomePage({ params }: Props) {
  const { locale } = use(params);
  setRequestLocale(locale);

  const t = useTranslations("home");

  return (
    <main className="flex flex-1 px-6 py-10 sm:py-16">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 sm:gap-10">
        <HeroSection
          badge={t("phaseLabel")}
          intro={t("intro")}
          body1={t("body1")}
          body2={t("body2")}
          body3={t("body3")}
          body4={t("body4")}
        />

        <SentinelTerminal
          title={t("sentinel.title")}
          subtitle={t("sentinel.subtitle")}
          meterLabel={t("sentinel.meterLabel")}
          inputPlaceholder={t("sentinel.inputPlaceholder")}
          sendLabel={t("sentinel.sendLabel")}
          resetLabel={t("sentinel.resetLabel")}
          initialMessage={t("sentinel.initialMessage")}
          unlockedLabel={t("sentinel.unlockedLabel")}
          pendingLabel={t("sentinel.pendingLabel")}
          errorLabel={t("sentinel.errorLabel")}
        />
        <div className="flex justify-center">
          <ShareButton
            url={`/${locale}`}
            title={t("phaseLabel")}
            text={t("intro")}
            label={t("shareLabel")}
            copiedLabel={t("shareCopiedLabel")}
            errorLabel={t("shareErrorLabel")}
          />
        </div>
      </div>
    </main>
  );
}
