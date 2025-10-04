import React, { useState, useEffect, useCallback } from 'react';

const API_URL = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:3001';

interface SpotUniverseEntry {
  name: string;
  index: number;
  display_name?: string;
}

interface OrderBookLevel {
  px: string;
  sz: string;
  n: number;
}

interface OrderBook {
  levels: [OrderBookLevel[], OrderBookLevel[]];
  coin: string;
}

interface PairInfo {
  coin: string;
  current_price: number | null;
  best_bid: number | null;
  best_ask: number | null;
  spread: number | null;
  timestamp: number | null;
}

export default function App() {
  const [coin, setCoin] = useState('');
  const [coins, setCoins] = useState<SpotUniverseEntry[]>([]);
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [size, setSize] = useState('');
  const [price, setPrice] = useState('');
  const [orderBook, setOrderBook] = useState<OrderBook | null>(null);
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [bookError, setBookError] = useState('');
  const [serverStatus, setServerStatus] = useState<
    'connected' | 'disconnected' | 'checking'
  >('checking');
  const [showCoinDropdown, setShowCoinDropdown] = useState(false);
  const [coinSearch, setCoinSearch] = useState('');
  const [pairInfo, setPairInfo] = useState<PairInfo | null>(null);

  const checkServerHealth = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/health`);
      if (response.ok) {
        const data = await response.json();
        setServerStatus(data.status === 'ok' ? 'connected' : 'disconnected');
      } else {
        setServerStatus('disconnected');
      }
    } catch (error) {
      console.error('Server health check failed:', error);
      setServerStatus('disconnected');
    }
  }, []);

  const fetchCoins = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/spot-meta`);
      if (!response.ok) throw new Error('Failed to load coin list');

      const data = await response.json();
      const universe = Array.isArray(data?.universe) ? data.universe : [];
      setCoins(universe);

      if (!coin && universe.length > 0) {
        // Set PURR/USDC as default if available, otherwise first available pair
        const defaultCoin =
          universe.find(
            (c: SpotUniverseEntry) =>
              c.name === 'PURR/USDC' || c.display_name === 'PURR/USDC',
          ) || universe[0];
        setCoin(defaultCoin.name);
      }
    } catch (error) {
      console.error('Error fetching coins:', error);
      setBookError('Failed to load available coins');
    }
  }, [coin]);

  const fetchOrderBook = useCallback(async () => {
    if (!coin) return;

    try {
      const response = await fetch(
        `${API_URL}/api/order-book?coin=${encodeURIComponent(coin)}`,
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data?.error || 'Unable to load order book');
      }

      const data = await response.json();
      setOrderBook(data);
      setBookError('');
    } catch (error) {
      console.error('Error fetching order book:', error);
      setBookError((error as Error).message);
      setOrderBook(null);
    }
  }, [coin]);

  const fetchPairInfo = useCallback(async () => {
    if (!coin) return;

    try {
      const response = await fetch(
        `${API_URL}/api/pair-info?coin=${encodeURIComponent(coin)}`,
      );
      if (!response.ok) {
        throw new Error('Unable to load pair info');
      }

      const data = await response.json();
      setPairInfo(data);
    } catch (error) {
      console.error('Error fetching pair info:', error);
      setPairInfo(null);
    }
  }, [coin]);

  useEffect(() => {
    checkServerHealth();
    fetchCoins();

    // Check server health every 30 seconds
    const healthInterval = setInterval(checkServerHealth, 30000);
    return () => clearInterval(healthInterval);
  }, [checkServerHealth, fetchCoins]);

  useEffect(() => {
    if (!coin) return;

    fetchOrderBook();
    fetchPairInfo();
    const interval = setInterval(() => {
      fetchOrderBook();
      fetchPairInfo();
    }, 5000);
    return () => clearInterval(interval);
  }, [coin, fetchOrderBook, fetchPairInfo]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const dropdown = document.getElementById('coin-dropdown-container');
      if (dropdown && !dropdown.contains(event.target as Node)) {
        setShowCoinDropdown(false);
      }
    };

    if (showCoinDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      return () =>
        document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showCoinDropdown]);

  const placeOrder = async () => {
    if (!coin) {
      setResult('Please select a coin before placing an order');
      return;
    }

    const numSize = parseFloat(size);
    const numPrice = parseFloat(price);

    if (!numSize || numSize <= 0) {
      setResult('Please enter a valid size (greater than 0)');
      return;
    }

    if (!numPrice || numPrice <= 0) {
      setResult('Please enter a valid price (greater than 0)');
      return;
    }

    if (numPrice * numSize < 10) {
      setResult('Order value must be at least 10 USDC');
      return;
    }

    setLoading(true);
    setResult('');

    try {
      const response = await fetch(`${API_URL}/api/place-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          coin,
          isBuy: side === 'buy',
          size: numSize,
          price: numPrice,
        }),
      });

      const data = await response.json();

      if (response.ok && data.status === 'ok') {
        const orderData = data.response?.data?.statuses?.[0];
        if (orderData?.resting?.oid) {
          setResult(
            `✅ Order placed successfully! ${side.toUpperCase()} ${numSize} ${coin} @ ${numPrice} (Order ID: ${
              orderData.resting.oid
            })`,
          );
        } else if (orderData?.filled) {
          setResult(
            `✅ Order filled immediately! ${side.toUpperCase()} ${numSize} ${coin} @ ${numPrice}`,
          );
        } else {
          setResult(
            `✅ Order placed successfully! ${side.toUpperCase()} ${numSize} ${coin} @ ${numPrice}`,
          );
        }
        setSize('');
        setPrice('');
        setTimeout(fetchOrderBook, 1000);
      } else {
        setResult(
          `❌ Order failed: ${
            data.response?.data?.statuses?.[0]?.error ||
            data.error ||
            'Unknown error'
          }`,
        );
      }
    } catch (error) {
      setResult(`❌ Error placing order: ${(error as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '24px' }}>
      <header style={{ marginBottom: '32px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            marginBottom: '8px',
          }}
        >
          <h1 style={{ fontSize: '28px', fontWeight: '700', margin: '0' }}>
            HyperCore Trading Terminal
          </h1>
          <div
            style={{
              padding: '4px 8px',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: '600',
              backgroundColor:
                serverStatus === 'connected'
                  ? '#dcfce7'
                  : serverStatus === 'disconnected'
                  ? '#fef2f2'
                  : '#f3f4f6',
              color:
                serverStatus === 'connected'
                  ? '#166534'
                  : serverStatus === 'disconnected'
                  ? '#dc2626'
                  : '#6b7280',
              border: `1px solid ${
                serverStatus === 'connected'
                  ? '#bbf7d0'
                  : serverStatus === 'disconnected'
                  ? '#fecaca'
                  : '#d1d5db'
              }`,
            }}
          >
            {serverStatus === 'connected'
              ? '● CONNECTED'
              : serverStatus === 'disconnected'
              ? '● DISCONNECTED'
              : '● CHECKING...'}
          </div>
        </div>
        <p className="text-gray">
          Real-time trading interface for Hyperliquid testnet
        </p>
      </header>

      <div
        style={{
          display: 'grid',
          gap: '24px',
          gridTemplateColumns: 'repeat(auto-fit, minmax(500px, 1fr))',
        }}
      >
        {/* Coin Selection */}
        <div className="card">
          <h2
            style={{
              fontSize: '18px',
              fontWeight: '600',
              marginBottom: '16px',
            }}
          >
            Select Trading Pair
          </h2>

          {/* Popular Trading Pairs Quick Selection */}
          <div style={{ marginBottom: '16px' }}>
            <div
              style={{
                display: 'flex',
                gap: '8px',
                flexWrap: 'wrap',
                marginBottom: '12px',
              }}
            >
              {coins.slice(0, 6).map((popularCoin) => (
                <button
                  key={popularCoin.name}
                  onClick={() => {
                    setCoin(popularCoin.name);
                    setCoinSearch('');
                    setShowCoinDropdown(false);
                  }}
                  style={{
                    padding: '6px 12px',
                    fontSize: '12px',
                    borderRadius: '4px',
                    backgroundColor:
                      coin === popularCoin.name ? '#3b82f6' : '#f3f4f6',
                    color: coin === popularCoin.name ? 'white' : '#374151',
                    border: `1px solid ${
                      coin === popularCoin.name ? '#3b82f6' : '#d1d5db'
                    }`,
                    cursor: 'pointer',
                    fontWeight: coin === popularCoin.name ? '600' : '400',
                  }}
                >
                  {popularCoin.display_name || popularCoin.name}
                </button>
              ))}
            </div>
          </div>

          {/* Enhanced Coin Selection with Dropdown */}
          <div id="coin-dropdown-container" style={{ position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <label style={{ fontWeight: '500', minWidth: '40px' }}>
                Pair:
              </label>
              <div style={{ flex: 1, position: 'relative' }}>
                <input
                  value={coinSearch || coin}
                  onChange={(e) => {
                    setCoinSearch(e.target.value);
                    setShowCoinDropdown(true);
                  }}
                  onFocus={() => setShowCoinDropdown(true)}
                  placeholder="Search or select a trading pair..."
                  style={{
                    width: '100%',
                    paddingRight: '32px',
                    backgroundColor: '#f9fafb',
                    border: '2px solid #e5e7eb',
                    borderRadius: '6px',
                    padding: '10px 12px',
                    fontSize: '14px',
                  }}
                />
                <button
                  onClick={() => setShowCoinDropdown(!showCoinDropdown)}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '16px',
                    color: '#6b7280',
                  }}
                >
                  {showCoinDropdown ? '▲' : '▼'}
                </button>

                {/* Dropdown List */}
                {showCoinDropdown && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      backgroundColor: 'white',
                      border: '1px solid #d1d5db',
                      borderRadius: '6px',
                      maxHeight: '200px',
                      overflowY: 'auto',
                      zIndex: 1000,
                      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                    }}
                  >
                    {coins
                      .filter(
                        (entry) =>
                          !coinSearch ||
                          (entry.display_name || entry.name)
                            .toLowerCase()
                            .includes(coinSearch.toLowerCase()) ||
                          entry.name
                            .toLowerCase()
                            .includes(coinSearch.toLowerCase()),
                      )
                      .slice(0, 20)
                      .map((entry) => (
                        <div
                          key={entry.index}
                          onClick={() => {
                            setCoin(entry.name);
                            setCoinSearch('');
                            setShowCoinDropdown(false);
                          }}
                          style={{
                            padding: '12px',
                            cursor: 'pointer',
                            borderBottom: '1px solid #f3f4f6',
                            backgroundColor:
                              coin === entry.name ? '#f0f9ff' : 'white',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#f9fafb';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor =
                              coin === entry.name ? '#f0f9ff' : 'white';
                          }}
                        >
                          <span style={{ fontWeight: '500' }}>
                            {entry.display_name || entry.name}
                          </span>
                          <span style={{ fontSize: '12px', color: '#6b7280' }}>
                            #{entry.index}
                          </span>
                        </div>
                      ))}
                    {coins.filter(
                      (entry) =>
                        !coinSearch ||
                        entry.name
                          .toLowerCase()
                          .includes(coinSearch.toLowerCase()),
                    ).length === 0 && (
                      <div
                        style={{
                          padding: '12px',
                          color: '#6b7280',
                          textAlign: 'center',
                        }}
                      >
                        No trading pairs found
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Selection Info */}
            <div
              style={{
                marginTop: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              {coin && (
                <div
                  style={{
                    padding: '6px 12px',
                    backgroundColor: '#dcfce7',
                    color: '#166534',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontWeight: '600',
                  }}
                >
                  Selected:{' '}
                  {coins.find((c) => c.name === coin)?.display_name || coin}
                </div>
              )}
              {coins.length > 0 && (
                <p
                  style={{
                    fontSize: '12px',
                    color: '#6b7280',
                    margin: 0,
                  }}
                >
                  {coins.length} pairs available
                </p>
              )}
            </div>

            {/* Pair Information Display */}
            {coin && pairInfo && (
              <div
                style={{
                  marginTop: '16px',
                  padding: '12px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '6px',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {pairInfo.current_price && (
                    <div>
                      <div
                        style={{
                          fontSize: '11px',
                          color: '#64748b',
                          fontWeight: '500',
                        }}
                      >
                        CURRENT PRICE
                      </div>
                      <div
                        style={{
                          fontSize: '14px',
                          fontWeight: '600',
                          color: '#1e293b',
                        }}
                      >
                        ${pairInfo.current_price.toFixed(4)}
                      </div>
                    </div>
                  )}
                  {pairInfo.best_bid && (
                    <div>
                      <div
                        style={{
                          fontSize: '11px',
                          color: '#64748b',
                          fontWeight: '500',
                        }}
                      >
                        BEST BID
                      </div>
                      <div
                        style={{
                          fontSize: '14px',
                          fontWeight: '600',
                          color: '#059669',
                        }}
                      >
                        ${pairInfo.best_bid.toFixed(4)}
                      </div>
                    </div>
                  )}
                  {pairInfo.best_ask && (
                    <div>
                      <div
                        style={{
                          fontSize: '11px',
                          color: '#64748b',
                          fontWeight: '500',
                        }}
                      >
                        BEST ASK
                      </div>
                      <div
                        style={{
                          fontSize: '14px',
                          fontWeight: '600',
                          color: '#dc2626',
                        }}
                      >
                        ${pairInfo.best_ask.toFixed(4)}
                      </div>
                    </div>
                  )}
                  {pairInfo.spread && (
                    <div>
                      <div
                        style={{
                          fontSize: '11px',
                          color: '#64748b',
                          fontWeight: '500',
                        }}
                      >
                        SPREAD
                      </div>
                      <div
                        style={{
                          fontSize: '14px',
                          fontWeight: '600',
                          color: '#7c3aed',
                        }}
                      >
                        ${pairInfo.spread.toFixed(4)}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Order Form */}
        <div className="card">
          <h2
            style={{
              fontSize: '18px',
              fontWeight: '600',
              marginBottom: '16px',
            }}
          >
            Place Order
          </h2>
          <div style={{ display: 'grid', gap: '16px' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '12px',
              }}
            >
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: '4px',
                    fontWeight: '500',
                  }}
                >
                  Side
                </label>
                <select
                  value={side}
                  onChange={(e) => setSide(e.target.value as 'buy' | 'sell')}
                  style={{ width: '100%' }}
                >
                  <option value="buy">Buy</option>
                  <option value="sell">Sell</option>
                </select>
              </div>
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: '4px',
                    fontWeight: '500',
                  }}
                >
                  Size
                </label>
                <input
                  type="number"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="0.1"
                  min="0"
                  step="any"
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: '4px',
                    fontWeight: '500',
                  }}
                >
                  Price
                </label>
                <input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="5.0"
                  min="0"
                  step="any"
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <button
              onClick={placeOrder}
              disabled={loading || !coin}
              style={{
                backgroundColor: side === 'buy' ? '#10b981' : '#ef4444',
                color: 'white',
                padding: '12px 24px',
                fontSize: '16px',
                fontWeight: '600',
              }}
            >
              {loading
                ? 'Placing Order...'
                : `Place ${side.toUpperCase()} Order`}
            </button>

            {result && (
              <div
                style={{
                  padding: '12px',
                  borderRadius: '8px',
                  backgroundColor: result.includes('✅')
                    ? '#dcfce7'
                    : '#fef2f2',
                  color: result.includes('✅') ? '#166534' : '#dc2626',
                  border: `1px solid ${
                    result.includes('✅') ? '#bbf7d0' : '#fecaca'
                  }`,
                }}
              >
                {result}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Order Book */}
      {coin && (
        <div className="card" style={{ marginTop: '24px' }}>
          <h2
            style={{
              fontSize: '18px',
              fontWeight: '600',
              marginBottom: '16px',
            }}
          >
            Order Book -{' '}
            {coins.find((c) => c.name === coin)?.display_name || coin}
          </h2>

          {bookError ? (
            <div
              style={{
                padding: '12px',
                backgroundColor: '#fef2f2',
                color: '#dc2626',
                borderRadius: '8px',
                border: '1px solid #fecaca',
              }}
            >
              {bookError}
            </div>
          ) : orderBook ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '24px',
              }}
            >
              <div>
                <h3
                  className="text-green"
                  style={{ marginBottom: '12px', fontWeight: '600' }}
                >
                  BIDS (Buy Orders)
                </h3>
                <table>
                  <thead>
                    <tr>
                      <th>Price</th>
                      <th>Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderBook.levels[0].slice(0, 10).map((level, i) => (
                      <tr key={i}>
                        <td className="text-green font-mono">{level.px}</td>
                        <td className="font-mono">{level.sz}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <h3
                  className="text-red"
                  style={{ marginBottom: '12px', fontWeight: '600' }}
                >
                  ASKS (Sell Orders)
                </h3>
                <table>
                  <thead>
                    <tr>
                      <th>Price</th>
                      <th>Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderBook.levels[1].slice(0, 10).map((level, i) => (
                      <tr key={i}>
                        <td className="text-red font-mono">{level.px}</td>
                        <td className="font-mono">{level.sz}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '24px' }}>
              <p className="text-gray">Loading order book...</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
