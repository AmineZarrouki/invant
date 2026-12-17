import { NextResponse } from 'next/server';
import { getCashConfig, calibrateCashBalance, computeLiveStats } from '@/lib/db';

export async function GET() {
  try {
    const cashConfig = await getCashConfig();
    return NextResponse.json({ success: true, ...cashConfig });
  } catch (error) {
    console.error('API Cash Config GET error:', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors du chargement de la configuration caisse' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const amount = Number(body.amount);
    if (!Number.isFinite(amount)) {
      return NextResponse.json(
        { success: false, error: 'Montant en caisse invalide.' },
        { status: 400 }
      );
    }

    const cashConfig = await calibrateCashBalance(amount);
    const { stats } = await computeLiveStats({ cashConfig });

    return NextResponse.json({
      success: true,
      initialCashBalance: cashConfig.initialCashBalance,
      baselineNetFlow: cashConfig.baselineNetFlow,
      calibratedAt: cashConfig.calibratedAt,
      stats,
    });
  } catch (error: any) {
    console.error('API Cash Config PUT error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur lors de la calibration de la caisse' },
      { status: 400 }
    );
  }
}

export const POST = PUT;
