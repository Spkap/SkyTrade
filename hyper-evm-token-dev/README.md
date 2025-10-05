### Task Summary: MYT Token on Hyperliquid Testnet

| Task                                                                | Status                                                 |
| ------------------------------------------------------------------- | ------------------------------------------------------ |
| 1. Create ERC-20 token on HyperEVM testnet (TOKEN)                  | ✅ Completed                                           |
| 2. Bridge TOKEN to HyperCore side of the blockchain                 | ❌ Blocked (requires token registry auction win)       |
| 3. Make trades in TOKEN via HyperCore order book (programmatic CLI) | ❌ Blocked (no token registration, no trading pair)    |
| 4. Build minimalistic front-end to aid trading on HyperCore         | ✅ Completed (works with registered tokens, not TOKEN) |

---

# Hyper EVM Token Development

A complete development environment for creating, deploying, and trading ERC-20 tokens on Hyperliquid's EVM testnet. Includes Solidity contracts, deployment scripts, trading utilities, and a web-based trading interface.

---

## Features

- **ERC-20 Token Contract**: Standard ERC-20 implementation with initial supply
- **Foundry Integration**: Fast compilation, testing, and deployment with Foundry
- **Trading Scripts**: Python CLI tools for placing orders on Hyperliquid
- **Web Trading Interface**: React-based frontend for real-time trading
- **API Backend**: Flask server providing REST API for trading operations
- **Order Book Display**: Live bid/ask data visualization
- **Testnet Support**: Full testnet environment for safe development

---

##  Demo

Watch the demo video: [Demo Video](https://drive.google.com/file/d/1hA2hWqKPuF2Zi1fZmsXH_yeV2yCb9TMS/view)

---

## Architecture

- **Smart Contracts**: Solidity + Foundry (ERC-20 token)
- **Deployment**: Foundry scripts for EVM deployment
- **Trading Backend**: Python Flask + Hyperliquid SDK
- **Frontend**: React + TypeScript + Vite
- **Network**: Hyperliquid Testnet EVM
- **Trading**: Spot trading via Hyperliquid order book

---

## Prerequisites

- [Foundry](https://book.getfoundry.sh/getting-started/installation) (for Solidity development)
- Node.js 18+ and npm
- Python 3.8+
- Git

---

## 🔧 Setup

### 1. Clone and Install Dependencies

```bash
# Install Foundry (if not already installed)
curl -L https://foundry.paradigm.xyz | bash
foundryup

# Install Foundry dependencies (Solidity libraries)
forge install foundry-rs/forge-std --no-commit
forge install OpenZeppelin/openzeppelin-contracts --no-commit
forge install hyperliquid-dex/hyper-evm-lib --no-commit

# Install Node dependencies (root level)
npm install

# Install frontend dependencies
cd frontend
npm install
cd ..

# Install Python dependencies
cd python-server
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cd ..
```

### 2. Environment Configuration

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Edit `.env` with your testnet private key:

```
PRIVATE_KEY=your_testnet_private_key_here
HL_RPC=https://rpc.hyperliquid-testnet.xyz/evm
```

**Security Warning**: Never commit `.env` or use mainnet keys in development.

---

## Running the Project

### Deploy the Token

```bash
# Set your private key
export PRIVATE_KEY=your_private_key

# Deploy to testnet
forge script script/DeployMyToken.s.sol --rpc-url $HL_RPC --broadcast --verify
```

### Run Trading Scripts

```bash
# Activate Python environment (from project root)
source python-server/venv/bin/activate

# Place a buy order
# Note: run `trade_token.py` from the repository root so it can load `.env`
python trade_token.py --side buy --size 100 --price 0.01

# View order book
python trade_token.py --show-book
```

### Start Web Interface

```bash
# Terminal 1: Start backend API (from project root)
source python-server/venv/bin/activate
cd python-server
python server.py

# Terminal 2: Start frontend
cd frontend
npm run dev
```

Access the trading interface at [http://localhost:3002](http://localhost:3002)

---

## ⚠️ Important Technical Notes: Why Bridging and Trading Failed

Our task was to:

1. Create an ERC-20 token on HyperEVM testnet (done)
2. Bridge it to HyperCore
3. Trade it via an order book on HyperCore
4. Build a minimalistic front-end to support this

### What Actually Happens Under the Hood

- The **CoreWriterLib** smart contract library handles bridging between HyperEVM and HyperCore.
- It uses **PrecompileLib.getTokenIndex(tokenAddress)** to look up the registered token index from the **TokenRegistry** on HyperCore.
- Bridging attempts fail if token is not yet registered (token index absent), reverting with error like `0xde6137d1`.
- The token registration requires securing a **spot token slot via a Dutch auction**—a process that assigns a token index and allows subsequent steps like token bridging and trading.

### Why Our Bridging and Trading Attempts Failed

- We successfully deployed the ERC-20 token (MYT) on HyperEVM.
- However, the token is **not registered in the Hyperliquid TokenRegistry** because the Dutch auction is in progress or the slot is owned by someone else.
- The current auction price on testnet is **3,261 HYPE tokens**, which we do not have in our wallet addresses (<5 HYPE total).
- Because of this, calling bridge functions or trading MYT on order books fails. The system does not recognize the token and thus refuses operations that depend on the registry.
- The token must first be registered via a **competitive and costly auction**, then linked from the ERC-20 contract to the newly created HIP-1 token representation on HyperCore.

### Technical Flow Required to Complete Registration

1. Win the auction for a spot slot and receive a token index.
2. Deploy HIP-1 token on HyperCore, allocating tokens to the system address.
3. Link the ERC-20 contract address on HyperEVM to the HIP-1 token.
4. Register trading pairs (e.g., MYT/USDC) on HyperCore.
5. Bridge and trading functions become operational.

### Why This Design?

This Dutch auction and registration system:

- Prevents spam token deployments.
- Simulates real economic constraints even on testnet.
- Ensures serious projects only register tokens.

---

## What We be Demonstrated Today

- **Token deployment is complete and verified on HyperEVM.**
- **Trading infrastructure (CLI, backend API, frontend UI) is fully functional** with registered tokens like PURR or HYPE.

---
