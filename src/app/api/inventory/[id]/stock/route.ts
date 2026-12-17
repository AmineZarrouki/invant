import { NextResponse } from 'next/server';
import { adjustEquipmentStock, computeLiveStats } from '@/lib/db';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const delta = Number(body.delta);

    if (isNaN(delta)) {
      return NextResponse.json({ success: false, error: 'Delta invalide' }, { status: 400 });
    }

    const result = await adjustEquipmentStock(id, delta, {
      size: body.size,
      color: body.color,
    });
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
    console.error('API Stock Adjust error:', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors de l’ajustement de stock' },
      { status: 500 }
    );
  }
}
