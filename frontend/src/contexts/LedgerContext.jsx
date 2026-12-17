/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { createContext, useContext, useState, useEffect, lazy, Suspense } from 'react';

const PartyLedgerModal = lazy(() => import('../components/PartyLedgerModal'));
const ItemLedgerModal = lazy(() => import('../components/ItemLedgerModal'));
const VoucherModal = lazy(() => import('../components/VoucherModal'));

const defaultLedgerState = {
  openPartyLedger: () => {},
  openItemLedger: () => {},
  openVoucher: () => {},
  closeModals: () => {}
};

const LedgerContext = createContext(defaultLedgerState);

export const useLedger = () => useContext(LedgerContext) || defaultLedgerState;

export const LedgerProvider = ({ children }) => {
  const [party, setParty] = useState(null); // { accountCode, partyName }
  const [item, setItem] = useState(null); // { itemCode, itemName }
  const [voucher, setVoucher] = useState(null); // { id }
  const [modalStack, setModalStack] = useState([]); // Chronological stack: ['party', 'item', 'voucher']

  const openPartyLedger = (accountCode, partyName = '', extra = {}) => {
    const isGenericCode = (c) => !c || String(c) === '1' || String(c).toLowerCase().includes('cash') || String(c).toLowerCase().includes('sales') || String(c).toLowerCase().includes('purchase');
    const pTrim = (partyName || '').trim().toLowerCase();
    const isGenericParty = !pTrim || ['cash', 'cash a/c', 'cash account', 'cash sales', 'cash purchase', 'general', 'walk-in', 'walk-in cash'].includes(pTrim);
    const cleanCode = (isGenericCode(accountCode) && !isGenericParty) ? null : accountCode;
    setParty({ accountCode: cleanCode, partyName, ...extra });
    setModalStack(prev => [...prev.filter(m => m !== 'party'), 'party']);
  };

  const openItemLedger = (itemCode, itemName = '') => {
    setItem({ itemCode, itemName });
    setModalStack(prev => [...prev.filter(m => m !== 'item'), 'item']);
  };

  const openVoucher = (id) => {
    setVoucher({ id });
    setModalStack(prev => [...prev.filter(m => m !== 'voucher'), 'voucher']);
  };

  const closePartyLedger = () => {
    setParty(null);
    setModalStack(prev => prev.filter(m => m !== 'party'));
  };

  const closeItemLedger = () => {
    setItem(null);
    setModalStack(prev => prev.filter(m => m !== 'item'));
  };

  const closeVoucher = () => {
    setVoucher(null);
    setModalStack(prev => prev.filter(m => m !== 'voucher'));
  };

  const closeModals = () => {
    setParty(null);
    setItem(null);
    setVoucher(null);
    setModalStack([]);
  };

  const getZIndex = (type) => {
    const idx = modalStack.indexOf(type);
    if (idx === -1) return 10000;
    return 10000 + (idx * 50);
  };

  // Global Escape key handler for stacked ledger & voucher modals
  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        // If an inner popup / dialog is open (e.g. Auto Stock Alert popup), let the inner popup handle Escape and close first!
        if (document.querySelector('[data-nested-modal="true"]')) {
          return;
        }
        if (modalStack.length > 0) {
          const topModal = modalStack[modalStack.length - 1];
          if (topModal === 'voucher') closeVoucher();
          else if (topModal === 'item') closeItemLedger();
          else if (topModal === 'party') closePartyLedger();
        } else {
          if (voucher) closeVoucher();
          else if (item) closeItemLedger();
          else if (party) closePartyLedger();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalStack, voucher, item, party]);

  return (
    <LedgerContext.Provider value={{ openPartyLedger, openItemLedger, openVoucher, closeModals }}>
      {children}
      <Suspense fallback={null}>
        {party && (
          <PartyLedgerModal
            accountCode={party.accountCode}
            partyName={party.partyName}
            mobileNo={party.mobileNo}
            address={party.address}
            onClose={closePartyLedger}
            zIndex={getZIndex('party')}
          />
        )}
        {item && (
          <ItemLedgerModal
            itemCode={item.itemCode}
            itemName={item.itemName}
            onClose={closeItemLedger}
            zIndex={getZIndex('item')}
          />
        )}
        {voucher && (
          <VoucherModal
            voucherId={voucher.id}
            onClose={closeVoucher}
            zIndex={getZIndex('voucher')}
          />
        )}
      </Suspense>
    </LedgerContext.Provider>
  );
};
