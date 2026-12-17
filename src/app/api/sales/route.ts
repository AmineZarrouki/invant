import { NextResponse } from 'next/server';
import {
  getSales,
  recordSale,
  recordBatchSale,
  refundSalesBatch,
  getMonthlyIncomes,
  computeLiveStats,
} from '@/lib/db';

export async function GET() {
  try {
    const sales = await getSales();
    const monthlyIncomes = await getMonthlyIncomes(sales);
    return NextResponse.json({ success: true, sales, monthlyIncomes });
  } catch (error) {
    console.error('API Sales GET error:', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors du chargement des ventes' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Check if it's a batch sale (Panier / Multi-item sale)
    if (Array.isArray(body.items) && body.items.length > 0) {
      const result = await recordBatchSale({
        items: body.items,
        buyerName: body.buyerName,
        paymentMethod: body.paymentMethod,
        notes: body.notes,
      });

      const ctx = await computeLiveStats();

      return NextResponse.json({
        success: true,
        isBatch: true,
        sales: result.sales,
        allSales: ctx.sales,
        updatedEquipment: result.updatedEquipment,
        monthlyIncomes: ctx.monthlyIncomes,
        stats: ctx.stats,
      });
    }

    // Single item sale
    const { equipmentId, size, color, quantity, unitPrice, buyerName, paymentMethod, notes } = body;

    if (!equipmentId || !quantity || quantity <= 0) {
      return NextResponse.json(
        { success: false, error: 'Informations de vente incomplètes' },
        { status: 400 }
      );
    }

    const result = await recordSale({
      equipmentId,
      size,
      color,
      quantity: Number(quantity),
      unitPrice: unitPrice !== undefined ? Number(unitPrice) : undefined,
      buyerName,
      paymentMethod,
      notes,
    });

    const ctx = await computeLiveStats();

    return NextResponse.json({
      success: true,
      sale: result.sale,
      updatedEquipment: result.updatedEquipment,
      monthlyIncomes: ctx.monthlyIncomes,
      stats: ctx.stats,
    });
  } catch (error: any) {
    console.error('API Sales POST error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur lors de l’enregistrement de la vente' },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json();
    const saleIds: string[] = Array.isArray(body?.saleIds) ? body.saleIds : [];
    if (saleIds.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Aucune vente sélectionnée à annuler' },
        { status: 400 }
      );
    }

    const result = await refundSalesBatch(saleIds);
    const ctx = await computeLiveStats();

    return NextResponse.json({
      success: true,
      refundedSales: result.refundedSales,
      equipment: ctx.equipment,
      sales: ctx.sales,
      monthlyIncomes: ctx.monthlyIncomes,
      stats: ctx.stats,
    });
  } catch (error: any) {
    console.error('API Sales Batch DELETE error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur lors de l’annulation des ventes' },
      { status: 400 }
    );
  }
}
