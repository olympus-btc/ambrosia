"use client";

import { Button, Card, CardBody, Progress } from "@heroui/react";
import { useTranslations } from "next-intl";

import { formatSats, formatSatsAsFiat } from "../utils/formatters";

const CHANNEL_STATE_NORMAL = "NORMAL";

const CLOSING_STATES = {
  ShuttingDown: "stateShuttingDown",
  Negotiating: "stateNegotiating",
  Closing: "stateClosing",
  Closed: "stateClosed",
};

function ChannelStateLabel({ state }) {
  const walletTranslations = useTranslations("wallet");

  if (state?.toUpperCase() === CHANNEL_STATE_NORMAL) {
    return (
      <div className="flex items-center space-x-1 mt-1">
        <span className="w-2 h-2 rounded-full bg-green-500" />
        <span className="text-sm text-forest">{state}</span>
      </div>
    );
  }
  const closingKey = CLOSING_STATES[state];
  if (closingKey) {
    return (
      <div className="flex items-center space-x-1 mt-1">
        <span className="w-2 h-2 rounded-full bg-orange-400" />
        <span className="text-sm text-orange-600">{walletTranslations(`nodeInfo.${closingKey}`)}</span>
      </div>
    );
  }
  return (
    <div className="flex items-center space-x-1 mt-1">
      <span className="w-2 h-2 rounded-full bg-red-500" />
      <span className="text-sm text-forest">{state}</span>
    </div>
  );
}

function ChannelFiatAmount({ amountFiat }) {
  if (!amountFiat) return null;

  return <span className="block text-xs text-forest">{amountFiat}</span>;
}

function ChannelAmountRow({ label, amountSat, amountFiat }) {
  const walletTranslations = useTranslations("wallet");

  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-forest">{label}</span>
      <div className="text-right whitespace-nowrap">
        <span className="block font-medium">
          {formatSats(amountSat)} {walletTranslations("nodeInfo.sats")}
        </span>
        <ChannelFiatAmount amountFiat={amountFiat} />
      </div>
    </div>
  );
}

export function ChannelCard({ channel, index, onClose, currentRate, currencyAcronym, locale }) {
  const walletTranslations = useTranslations("wallet");

  const formatChannelAmountAsFiat = (amountSat) => formatSatsAsFiat({
    amountSat,
    currentRate,
    currencyAcronym,
    locale,
  });

  const localBalanceFiat = formatChannelAmountAsFiat(channel.balanceSat);
  const totalCapacityFiat = formatChannelAmountAsFiat(channel.capacitySat);
  const inboundLiquidityFiat = formatChannelAmountAsFiat(channel.inboundLiquiditySat);

  return (
    <Card className="border" shadow="none">
      <CardBody className="p-4">
        <div className="flex justify-between items-start mb-3">
          <div>
            <h5 className="font-semibold text-deep">
              {walletTranslations("nodeInfo.channel")}{index + 1}
            </h5>
            <ChannelStateLabel state={channel.state} />
          </div>
          <div className="flex items-start gap-3">
            <div className="text-right">
              <p className="text-sm text-forest">{walletTranslations("nodeInfo.balanceSat")}</p>
              <p className="font-bold text-deep">
                {formatSats(channel.balanceSat)} {walletTranslations("nodeInfo.sats")}
              </p>
              <ChannelFiatAmount amountFiat={localBalanceFiat} />
            </div>
          </div>
        </div>
        <div className="space-y-2">
          <ChannelAmountRow
            label={walletTranslations("nodeInfo.capacitySat")}
            amountSat={channel.capacitySat}
            amountFiat={totalCapacityFiat}
          />
          <ChannelAmountRow
            label={walletTranslations("nodeInfo.inboundLiquidity")}
            amountSat={channel.inboundLiquiditySat}
            amountFiat={inboundLiquidityFiat}
          />
          {channel.balanceSat != null && channel.capacitySat != null && (
            <Progress
              aria-label={walletTranslations("closeChannel.balanceSummaryLabel")}
              value={(channel.balanceSat / channel.capacitySat) * 100}
              className="max-w-full"
              color="primary"
              size="sm"
            />
          )}
          <Button
            className="mt-4"
            size="sm"
            color="danger"
            onPress={() => onClose(channel)}
            isDisabled={!channel.channelId}
          >
            {walletTranslations("closeChannel.buttonLabel")}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
