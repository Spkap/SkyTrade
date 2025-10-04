#!/usr/bin/env python3

import os
import json
from flask import Flask, request, jsonify
from flask_cors import CORS
from hyperliquid.exchange import Exchange
from hyperliquid.info import Info
from hyperliquid.utils import constants
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app, origins=["http://localhost:3002", "http://localhost:3000"])

from dotenv import load_dotenv
load_dotenv('../.env')

PRIVATE_KEY = os.getenv('PRIVATE_KEY')
if not PRIVATE_KEY:
    raise ValueError("PRIVATE_KEY not found in environment variables")

if PRIVATE_KEY.startswith('0x'):
    PRIVATE_KEY = PRIVATE_KEY[2:]


info = Info(constants.TESTNET_API_URL, skip_ws=True)

from eth_account import Account
wallet = Account.from_key(PRIVATE_KEY)

exchange = Exchange(wallet, constants.TESTNET_API_URL, account_address=wallet.address)

@app.route('/api/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({"status": "ok"})

@app.route('/api/spot-meta', methods=['GET'])
def get_spot_meta():
    """Get spot trading metadata with enhanced pair names"""
    try:
        meta = info.spot_meta()
        
        if 'universe' in meta and 'tokens' in meta:
            tokens = meta['tokens']
            for pair in meta['universe']:
                if pair.get('name', '').startswith('@') and 'tokens' in pair:
                    token_indices = pair['tokens']
                    token_names = []
                    for token_idx in token_indices:
                        if token_idx < len(tokens):
                            token_names.append(tokens[token_idx]['name'])
                        else:
                            token_names.append(f'TOKEN_{token_idx}')
                    
                    if len(token_names) >= 2:
                        constructed_name = f"{token_names[0]}/{token_names[1]}"
                        pair['display_name'] = constructed_name
                    else:
                        pair['display_name'] = pair['name']
                else:
                    pair['display_name'] = pair['name']
        
        return jsonify(meta)
    except Exception as e:
        logger.error(f"Error fetching spot meta: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/pair-info', methods=['GET'])
def get_pair_info():
    """Get current price and trading info for a specific pair"""
    try:
        coin = request.args.get('coin', 'PURR/USDC')
        coin = coin.strip()
        
        order_book = info.l2_snapshot(coin)
        current_price = None
        
        if order_book and order_book.get('levels'):
            bids = order_book['levels'][0]  # Buy orders
            asks = order_book['levels'][1]  # Sell orders
            
            if bids and asks:
                best_bid = float(bids[0]['px']) if bids else 0
                best_ask = float(asks[0]['px']) if asks else 0
                current_price = (best_bid + best_ask) / 2 if best_bid and best_ask else None
        
        
        return jsonify({
            "coin": coin,
            "current_price": current_price,
            "best_bid": float(bids[0]['px']) if order_book and order_book.get('levels') and bids else None,
            "best_ask": float(asks[0]['px']) if order_book and order_book.get('levels') and asks else None,
            "spread": (float(asks[0]['px']) - float(bids[0]['px'])) if order_book and order_book.get('levels') and bids and asks else None,
            "timestamp": order_book.get('time') if order_book else None
        })
    except Exception as e:
        logger.error(f"Error fetching pair info: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/order-book', methods=['GET'])
def get_order_book():
    """Get order book for a specific coin"""
    try:
        coin = request.args.get('coin', 'PURR/USDC')
        

        coin = coin.strip()
        
        order_book = info.l2_snapshot(coin)
        
        if not order_book or not order_book.get('levels'):
            return jsonify({"error": f"No order book data for {coin}"}), 404
            
        return jsonify({
            "coin": coin,
            **order_book
        })
    except Exception as e:
        logger.error(f"Error fetching order book: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/place-order', methods=['POST'])
def place_order():
    """Place a trading order"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({"error": "No JSON data provided"}), 400
            
        coin = data.get('coin', '').strip()
        is_buy = data.get('isBuy')
        size = data.get('size')
        price = data.get('price')
        

        if not coin:
            return jsonify({"error": "coin is required"}), 400
        if is_buy is None:
            return jsonify({"error": "isBuy is required"}), 400
        if size is None or size <= 0:
            return jsonify({"error": "size must be positive"}), 400
        if price is None or price <= 0:
            return jsonify({"error": "price must be positive"}), 400
            

        if price * size < 10:
            return jsonify({"error": "Order value must be at least 10 USDC"}), 400
            
        logger.info(f"Placing order: {coin}, buy={is_buy}, size={size}, price={price}")
        
        order_result = exchange.order(
            coin,
            is_buy,
            size,
            price,
            order_type={"limit": {"tif": "Gtc"}},
            reduce_only=False
        )
        
        logger.info(f"Order result: {order_result}")
        
        return jsonify(order_result)
        
    except Exception as e:
        logger.error(f"Error placing order: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/user-state', methods=['GET'])
def get_user_state():
    """Get user account state"""
    try:
        user_state = info.user_state(wallet.address)
        return jsonify(user_state)
    except Exception as e:
        logger.error(f"Error fetching user state: {e}")
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    logger.info(f"Trading with address: {wallet.address}")
    app.run(host='0.0.0.0', port=3001, debug=True)