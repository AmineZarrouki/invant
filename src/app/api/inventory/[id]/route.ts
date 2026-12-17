import { NextResponse } from 'next/server';
import {
  updateEquipment,
  deleteEquipment,
  computeLiveStats,
} from '@/lib/db';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const updates = await request.json();

    const result = await updateEquipment(id, updates);
    if (!result) {
      return NextResponse.json({ success: false, error: 'Équipement non trouvé' }, { status: 404 });
    }

    const { stats } = await computeLiveStats({ expenses: result.expenses });

    return NextResponse.json({
      success: true,
      item: result.item,
      addedExpense: result.addedExpense,
      expenses: result.expenses,
      stats,
    });
  } catch (error) {
    console.error('API Inventory PUT error:', error);
    return NextResponse.json({ success: false, error: 'Erreur lors de la mise à jour' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let reason = 'Suppression manuelle';
    try {
      const body = await request.json();
      if (body && body.reason) reason = body.reason;
    } catch {
      // Body is optional on DELETE
    }

    const result = await deleteEquipment(id, reason);
    if (!result.success) {
      return NextResponse.json({ success: false, error: 'Équipement non trouvé' }, { status: 404 });
    }

    const { stats } = await computeLiveStats();

    return NextResponse.json({ success: true, deletedLog: result.deletedLog, stats });
  } catch (error) {
    console.error('API Inventory DELETE error:', error);
    return NextResponse.json({ success: false, error: 'Erreur lors de la suppression' }, { status: 500 });
  }
}
