import { NextResponse } from 'next/server';
import {
  getExpenses,
  addInventoryExpense,
  importExpensesFromInventory,
  deleteInventoryExpense,
  computeLiveStats,
} from '@/lib/db';

export async function GET() {
  try {
    const expenses = await getExpenses();
    return NextResponse.json({ success: true, expenses });
  } catch (error) {
    console.error('API Expenses GET error:', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors du chargement des dépenses matériel' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Batch import from existing inventory
    if (Array.isArray(body.items)) {
      const { addedCount, expenses } = await importExpensesFromInventory(body.items);
      const { stats } = await computeLiveStats({ expenses });
      return NextResponse.json({
        success: true,
        addedCount,
        expenses,
        stats,
      });
    }

    // Single manual purchase expense
    const { expense, expenses } = await addInventoryExpense({
      equipmentId: body.equipmentId,
      equipmentName: body.equipmentName,
      category: body.category,
      brand: body.brand,
      size: body.size,
      color: body.color,
      quantity: Number(body.quantity),
      unitCost: Number(body.unitCost),
      expenseType: body.expenseType,
      date: body.date,
      notes: body.notes,
    });

    const { stats } = await computeLiveStats({ expenses });
    return NextResponse.json({
      success: true,
      expense,
      expenses,
      stats,
    });
  } catch (error: any) {
    console.error('API Expenses POST error:', error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors de l'enregistrement de la dépense" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    let id = searchParams.get('id') || '';
    if (!id) {
      try {
        const body = await request.json();
        if (body && body.id) id = String(body.id);
      } catch {
        // Optional body
      }
    }
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Identifiant de dépense manquant' },
        { status: 400 }
      );
    }

    const { expenses } = await deleteInventoryExpense(id);
    const { stats } = await computeLiveStats({ expenses });
    return NextResponse.json({
      success: true,
      expenses,
      stats,
    });
  } catch (error: any) {
    console.error('API Expenses DELETE error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur lors de la suppression de la dépense' },
      { status: 400 }
    );
  }
}
