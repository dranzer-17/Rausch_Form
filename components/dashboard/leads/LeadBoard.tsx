'use client';

import { useLayoutEffect, useRef, useState, type DragEvent } from 'react';
import { SMART_LIMITED_STAGES } from '@/lib/lead-filters';
import { LEAD_STAGES, type LeadCard as LeadCardData, type LeadStage } from '../dashboard-data';
import { StatusGlyph, statusMeta } from '../ui';
import { BoardColumn, SkeletonCard } from './BoardColumn';
import { LeadCard } from './LeadCard';
import type { PagedBoard, PagedColumn } from './use-paged-cards';

type LeadBoardProps = {
  board: PagedBoard | null;
  setBoard: (update: (board: PagedBoard | null) => PagedBoard | null) => void;
  smartDefault: boolean;
  onLoadMore: (stage: LeadStage) => void;
  onOpen: (card: LeadCardData) => void;
  onMove: (card: LeadCardData, stage: LeadStage) => Promise<LeadCardData | null>;
};

/** Restarting contacts a real patient from day zero, so it is confirmed first (text kept verbatim). */
function confirmRestart(card: LeadCardData) {
  // A booked lead is restartable (a mis-clicked Booked needs an undo), so the
  // popup names the booking; moving it back to Booked undoes a mis-click here.
  return window.confirm(
    `${card.stage === 'booked' ? `${card.full_name} is booked. ` : ''}Restart outreach for ${card.full_name}?

The remaining schedule is discarded and a new cadence begins from today. They will be called and texted again from the first step.`
  );
}

function adjust<T extends Record<LeadStage, number> | null>(counts: T, stage: LeadStage, delta: number): T {
  return (counts && { ...counts, [stage]: Math.max(0, counts[stage] + delta) }) as T;
}

/** The board without one card (and its column and stage totals one lower). */
function removeCard(board: PagedBoard, id: string): PagedBoard {
  let next = board;
  for (const stage of LEAD_STAGES) {
    const column = next.columns[stage];
    if (!column.items.some((item) => item.id === id)) continue;
    next = {
      ...next,
      columns: { ...next.columns, [stage]: { ...column, items: column.items.filter((item) => item.id !== id), total: Math.max(0, column.total - 1) } },
      total_per_stage: adjust(next.total_per_stage, stage, -1),
      all_time_per_stage: adjust(next.all_time_per_stage, stage, -1),
    };
  }
  return next;
}

/** The board with a card placed in its stage column at `index` (top by default). */
function insertCard(board: PagedBoard, card: LeadCardData, index = 0): PagedBoard {
  const column: PagedColumn = board.columns[card.stage];
  const items = [...column.items];
  items.splice(Math.min(index, items.length), 0, card);
  return {
    ...board,
    columns: { ...board.columns, [card.stage]: { ...column, items, total: column.total + 1 } },
    total_per_stage: adjust(board.total_per_stage, card.stage, 1),
    all_time_per_stage: adjust(board.all_time_per_stage, card.stage, 1),
  };
}

/**
 * Sizes the board to fill the viewport below it, so each column scrolls on its own.
 * Measured after every render because the filter chips above can appear or wrap.
 */
function useFillViewport() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const node = ref.current;
      if (!node) return;
      const top = Math.round(node.getBoundingClientRect().top + window.scrollY);
      node.style.height = `max(440px, calc(100dvh - ${top}px - 24px))`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  });
  return ref;
}

/** Placeholder columns that mirror the real board, so the layout does not jump when data lands. */
function SkeletonColumns() {
  return LEAD_STAGES.map((stage) => <article className={`pipeline-column ${stage}`} key={stage}>
    <header><StatusGlyph stage={stage} /><h2>{statusMeta[stage].label}</h2><small>–</small></header>
    <div className="lead-stack"><SkeletonCard /><SkeletonCard /></div>
  </article>);
}

/**
 * Kanban board of paged columns. A card can be dropped only on its allowed, visible
 * stages; the move shows at once and is undone if the server refuses it.
 */
export function LeadBoard({ board, setBoard, smartDefault, onLoadMore, onOpen, onMove }: LeadBoardProps) {
  const [dragging, setDragging] = useState<LeadCardData | null>(null);
  const [over, setOver] = useState<LeadStage | null>(null);
  const moving = useRef(false);
  const ref = useFillViewport();

  if (!board) return <section className="pipeline" ref={ref} aria-busy="true" aria-label="Loading leads"><SkeletonColumns /></section>;

  const canDrop = (stage: LeadStage) => !!dragging && dragging.stage !== stage && !board.columns[stage].hidden && dragging.allowed_stages.includes(stage);

  async function drop(stage: LeadStage) {
    const card = dragging;
    setOver(null);
    setDragging(null);
    if (!card || moving.current || !canDrop(stage)) return;
    if (stage === 'new' && !confirmRestart(card)) return;
    const index = board?.columns[card.stage].items.findIndex((item) => item.id === card.id) ?? 0;
    moving.current = true;
    setBoard((shown) => shown && insertCard(removeCard(shown, card.id), { ...card, stage }));
    try {
      const updated = await onMove(card, stage);
      // Success: the server's card replaces the optimistic one (its stage may differ, e.g. it bounced back).
      // Failure: the card returns to where it was.
      setBoard((shown) => {
        if (!shown) return shown;
        const without = removeCard(shown, card.id);
        return updated ? insertCard(removeCard(without, updated.id), updated) : insertCard(without, card, index);
      });
    } finally {
      moving.current = false;
    }
  }

  return <section className="pipeline" ref={ref} aria-label="Lead board">
    {LEAD_STAGES.map((stage) => {
      const column = board.columns[stage];
      const target = over === stage && canDrop(stage);
      const allTime = smartDefault && SMART_LIMITED_STAGES.includes(stage) && board.all_time_per_stage ? board.all_time_per_stage[stage] : null;
      return <BoardColumn
        key={stage}
        stage={stage}
        column={column}
        allTimeTotal={allTime}
        dropTarget={target}
        dropHint={target ? (stage === 'new' ? 'Drop to restart outreach from day zero' : `Move to ${statusMeta[stage].label}`) : null}
        onDragOver={(event: DragEvent<HTMLElement>) => { if (!canDrop(stage)) return; event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setOver(stage); }}
        onDragLeave={() => setOver((current) => current === stage ? null : current)}
        onDrop={(event) => { event.preventDefault(); void drop(stage); }}
        onLoadMore={() => onLoadMore(stage)}
      >
        {column.items.map((card) => <LeadCard
          key={card.id}
          card={card}
          onOpen={() => onOpen(card)}
          dragging={dragging?.id === card.id}
          onDragStart={() => setDragging(card)}
          onDragEnd={() => { setDragging(null); setOver(null); }}
        />)}
      </BoardColumn>;
    })}
  </section>;
}
