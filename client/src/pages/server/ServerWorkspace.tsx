import React, { useState } from 'react';
import type { FloorTable, Order, OrderType } from '@roastline/shared';
import { FloorMapView } from './FloorMapView';
import { OrderComposer } from './OrderComposer';
import { GreekPaymentModal } from './GreekPaymentModal';
import { ActiveTableOrderModal } from './ActiveTableOrderModal';
import { ServerShiftHandoverModal } from './ServerShiftHandoverModal';

export function ServerWorkspace() {
  const [composerState, setComposerState] = useState<{
    orderType: OrderType;
    table: FloorTable | null;
    existingOrder: Order | null;
  } | null>(null);

  const [managingTable, setManagingTable] = useState<{
    table: FloorTable;
    order: Order;
  } | null>(null);

  const [paymentModal, setPaymentModal] = useState<{
    order: Order;
    receiptOnly: boolean;
  } | null>(null);

  const [showHandover, setShowHandover] = useState(false);

  return (
    <>
      {composerState ? (
        <OrderComposer
          orderType={composerState.orderType}
          table={composerState.table}
          existingOrder={composerState.existingOrder}
          onBack={() => setComposerState(null)}
          onOrderSubmitted={(order, openPayment) => {
            setComposerState(null);
            if (openPayment) {
              setPaymentModal({ order, receiptOnly: false });
            }
          }}
        />
      ) : (
        <FloorMapView
          onSelectTableToOrder={(table, existingOrder) =>
            setComposerState({ orderType: 'dine_in', table, existingOrder })
          }
          onManageActiveTable={(table, order) => setManagingTable({ table, order })}
          onOpenHandover={() => setShowHandover(true)}
          onStartTakeaway={() =>
            setComposerState({ orderType: 'takeaway', table: null, existingOrder: null })
          }
          onOpenPayment={(order, receiptOnly = false) =>
            setPaymentModal({ order, receiptOnly })
          }
        />
      )}

      {managingTable && (
        <ActiveTableOrderModal
          table={managingTable.table}
          order={managingTable.order}
          onClose={() => setManagingTable(null)}
          onAddMoreItems={(table, order) =>
            setComposerState({ orderType: 'dine_in', table, existingOrder: order })
          }
          onPayOrder={(order) => setPaymentModal({ order, receiptOnly: false })}
        />
      )}

      {paymentModal && (
        <GreekPaymentModal
          order={paymentModal.order}
          initialReceiptOnly={paymentModal.receiptOnly}
          onClose={() => setPaymentModal(null)}
        />
      )}

      {showHandover && <ServerShiftHandoverModal onClose={() => setShowHandover(false)} />}
    </>
  );
}
