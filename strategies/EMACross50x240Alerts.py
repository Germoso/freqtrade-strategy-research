"""Send alerts when EMA 50 crosses EMA 240 on a closed candle."""

import logging

import talib.abstract as ta
from freqtrade.enums import RunMode
from freqtrade.exceptions import OperationalException
from freqtrade.strategy import IStrategy
from pandas import DataFrame

logger = logging.getLogger(__name__)


class EMACross50x240Alerts(IStrategy):
    INTERFACE_VERSION = 3
    timeframe = "5m"
    startup_candle_count = 480
    minimal_roi = {}
    stoploss = -0.99

    def bot_start(self, **kwargs):
        if self.config.get("runmode") != RunMode.DRY_RUN:
            raise OperationalException("EMACross50x240Alerts requires dry-run mode.")

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        for period in (50, 240):
            dataframe[f"ema{period}"] = ta.EMA(dataframe, timeperiod=period)
        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        dataframe["enter_long"] = 0
        dataframe["enter_short"] = 0
        if len(dataframe) < 2 or self.dp.runmode != RunMode.DRY_RUN:
            return dataframe

        candles = dataframe.iloc[-2:]
        fast, slow = (candles[f"ema{period}"] for period in (50, 240))
        bullish = fast > slow
        bearish = fast < slow

        for crossed, direction, order in (
            (bullish, "alcista", "EMA50 > EMA240"),
            (bearish, "bajista", "EMA50 < EMA240"),
        ):
            if crossed.iloc[-1] and not crossed.iloc[-2]:
                candle = candles["date"].iloc[-1]
                pair = metadata["pair"]
                message = (
                    f"{pair} {self.timeframe} | Cruce {direction} | {order} | Vela {candle}"
                )
                logger.info(message)
                self.dp.send_msg(message)
        return dataframe

    def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        dataframe["exit_long"] = 0
        dataframe["exit_short"] = 0
        return dataframe
