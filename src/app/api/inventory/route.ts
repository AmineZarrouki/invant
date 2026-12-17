import { NextResponse } from 'next/server';
import {
  addEquipment,
  getPacks,
  getAuditLogs,
  computeLiveStats,
  getStorageStatus,
} from '@/lib/db';

export async function GET() {
  try {
    const [ctx, packs, auditLogs] = await Promise.all([
      computeLiveStats(),
      getPacks(),
      getAuditLogs(),
    ]);
    const storageStatus = getStorageStatus();
    return NextResponse.json({
      success: true,
      equipment: ctx.equipment,
      packs,
      sales: ctx.sales,
      deletions: ctx.deletions,
      monthlyIncomes: ctx.monthlyIncomes,
      expenses: ctx.expenses,
      auditLogs,
      stats: ctx.stats,
      isCloud: storageStatus.isCloud,
      isEphemeral: storageStatus.isEphemeral,
      provider: storageStatus.provider,
    });
  } catch (error) {
    console.error('API Inventory GET error:', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors du chargement de l’inventaire' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!body.name || !body.category) {
      return NextResponse.json(
        { success: false, error: 'Champs requis manquants (nom, catégorie)' },
        { status: 400 }
      );
    }

    let sizes = body.sizes;
    if (!sizes || !Array.isArray(sizes) || sizes.length === 0) {
      // Fallback for legacy format or quick entry
      const fallbackColor = body.color !== undefined ? String(body.color).trim() : '';
      const fallbackQty = Number(body.stock) || 0;
      if (body.size) {
        sizes = [{ size: String(body.size).trim(), colors: [{ color: fallbackColor, quantity: fallbackQty }] }];
      } else {
        sizes = [{ colors: [{ color: fallbackColor, quantity: fallbackQty }] }];
      }
    }

    const { item: newItem, addedExpense, expenses } = await addEquipment(
      {
        name: body.name.trim(),
        category: body.category,
        brand: typeof body.brand === 'string' ? body.brand.trim() : '',
        model: body.model ? body.model.trim() : '',
        sizes,
        minStockAlert: body.minStockAlert !== undefined ? Math.max(0, Number(body.minStockAlert) || 0) : 3,
        costPrice: Number(body.costPrice) || 0,
        sellingPrice: Number(body.sellingPrice) || 0,
        barcode: body.barcode ? body.barcode.trim() : '',
        description: body.description ? body.description.trim() : '',
      },
      { recordExpense: body.recordExpense !== false }
    );

    const { stats } = await computeLiveStats({ expenses });

    return NextResponse.json({
      success: true,
      item: newItem,
      addedExpense,
      expenses,
      stats,
    });
  } catch (error) {
    console.error('API Inventory POST error:', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors de l’ajout de l’équipement' },
      { status: 500 }
    );
  }
}
