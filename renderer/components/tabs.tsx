import { translationAtom } from "@/atoms/translations-atom";
import { useAtomValue } from "jotai";
import React from "react";

type TabsProps = {
  selectedTab: number;
  setSelectedTab: (tab: number) => void;
};

export const TAB = {
  UPSCAYL: 0,
  NOBG: 1,
  SETTINGS: 2,
} as const;

const Tabs = ({ selectedTab, setSelectedTab }: TabsProps) => {
  const t = useAtomValue(translationAtom);

  const tabs = [
    { id: TAB.UPSCAYL, label: t("TITLE") },
    { id: TAB.NOBG, label: t("NOBG.TAB_TITLE") },
    { id: TAB.SETTINGS, label: t("SETTINGS.TITLE") },
  ];

  return (
    <div className="tabs-boxed tabs mx-auto mb-2">
      {tabs.map((tab) => (
        <a
          key={tab.id}
          className={`tab ${selectedTab === tab.id && "tab-active"}`}
          onClick={() => setSelectedTab(tab.id)}
        >
          {tab.label}
        </a>
      ))}
    </div>
  );
};

export default Tabs;
