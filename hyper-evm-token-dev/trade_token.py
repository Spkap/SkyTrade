#!/usr/bin/env python3
"""
Command line script to place trades for TOKEN on HyperCore (Hyperliquid) order book.
Uses the hyperliquid-python-sdk.
"""

import argparse
import os
import sys
from typing import Dict, Optional

import eth_account
import requests
from dotenv import load_dotenv
from hyperliquid.exchange import Exchange
from hyperliquid.info import Info
from hyperliquid.utils import constants


SPOT_META_CACHE: Dict[str, Dict] = {}
MIN_ORDER_VALUE = 10  # USDC


def fetch_spot_meta(base_url: str) -> Dict:
    if base_url in SPOT_META_CACHE:
        return SPOT_META_CACHE[base_url]

    response = requests.post(
        f"{base_url}/info",
        headers={"Content-Type": "application/json"},
        json={"type": "spotMeta"},
        timeout=10,
    )
    response.raise_for_status()
    data = response.json()
    SPOT_META_CACHE[base_url] = data
    return data


def resolve_coin_symbol(coin: Optional[str], base_url: str) -> str:
    symbol = (coin or "").strip()
    meta = fetch_spot_meta(base_url)
    universe = meta.get("universe", [])

    if not universe:
        raise RuntimeError("Spot universe is empty from Hyperliquid API")

    if symbol:
        if any(entry.get("name") == symbol for entry in universe):
            return symbol
        print(
            f"Warning: coin '{symbol}' not found in Hyperliquid spot universe. "
            "Falling back to the first available pair."
        )

    return universe[0].get("name")

def setup_exchange(private_key: str, base_url: str):
    """Setup the exchange connection."""
    if not private_key.startswith('0x'):
        private_key = '0x' + private_key

    wallet = eth_account.Account.from_key(private_key)

    info = Info(base_url=base_url, skip_ws=True)
    exchange = Exchange(wallet, base_url=base_url)

    return info, exchange, wallet.address

def place_order(exchange, coin: str, is_buy: bool, size: float, price: float):
    """Place a limit order."""
    order_type = {"limit": {"tif": "Gtc"}}
    result = exchange.order(coin, is_buy, size, price, order_type)
    return result

def get_order_book(info, coin: str):
    """Get the current order book for the coin."""
    try:
        l2_book = info.l2_snapshot(coin)
        return l2_book
    except Exception as e:
        print(f"Error getting order book: {e}")
        return None

def main():
    parser = argparse.ArgumentParser(description='Place trades for TOKEN on HyperCore')
    parser.add_argument('--private-key', help='Private key for the wallet (or set PRIVATE_KEY in .env)')
    parser.add_argument('--coin', default='TOKEN/USDC', help='Coin pair to trade (default: TOKEN/USDC)')
    parser.add_argument('--side', choices=['buy', 'sell'], help='Buy or sell')
    parser.add_argument('--size', type=float, help='Order size')
    parser.add_argument('--price', type=float, help='Limit price')
    parser.add_argument('--testnet', action='store_true', default=True, help='Use testnet (default: True)')
    parser.add_argument('--show-book', action='store_true', help='Show current order book')

    args = parser.parse_args()
    base_url = constants.TESTNET_API_URL if args.testnet else constants.MAINNET_API_URL

    try:
        coin = resolve_coin_symbol(args.coin, base_url)
    except Exception as exc:
        print(f"Error resolving coin: {exc}")
        sys.exit(1)

    needs_order = bool(args.side and args.size and args.price)

    private_key = args.private_key
    if needs_order and not private_key:
        load_dotenv()
        private_key = os.getenv('PRIVATE_KEY')
        if not private_key:
            print("Error: Private key not provided. Use --private-key or set PRIVATE_KEY in .env file")
            sys.exit(1)

    exchange = None
    info = Info(base_url=base_url, skip_ws=True)

    if needs_order:
        try:
            info, exchange, address = setup_exchange(private_key, base_url)
            print(f"Connected with address: {address}")
        except Exception as e:
            print(f"Failed to setup exchange: {e}")
            sys.exit(1)

    if args.show_book:
        print(f"Current order book for {coin}:")
        book = get_order_book(info, coin)
        if book and 'levels' in book:
            print("Bids (buy orders):")
            for level in book['levels'][0][:5]:  # Top 5 bids
                print(f"  Price: {level['px']}, Size: {level['sz']}")
            print("Asks (sell orders):")
            for level in book['levels'][1][:5]:  # Top 5 asks
                print(f"  Price: {level['px']}, Size: {level['sz']}")
        else:
            print("Could not retrieve order book")

        if not needs_order:
            return

    if needs_order and exchange is not None:
        is_buy = args.side == 'buy'
        size = float(args.size)
        price = float(args.price)

        if price * size < MIN_ORDER_VALUE:
            print(f"Error: order value must be at least {MIN_ORDER_VALUE} USDC")
            sys.exit(1)

        print(f"\nPlacing {'buy' if is_buy else 'sell'} order: {size} {coin} @ {price}")

        try:
            result = place_order(exchange, coin, is_buy, size, price)
            print("Order result:", result)
            if isinstance(result, dict) and result.get('status') == 'ok':
                # Check if all statuses are successful
                statuses = result.get('response', {}).get('data', {}).get('statuses', [])
                if all('error' not in status for status in statuses):
                    print("Order placed successfully!")
                else:
                    print("Order failed with errors:")
                    for status in statuses:
                        if 'error' in status:
                            print(f"  {status['error']}")
            else:
                print("Order failed:", result)
        except Exception as e:
            print(f"Error placing order: {e}")
            sys.exit(1)

if __name__ == "__main__":
    main()