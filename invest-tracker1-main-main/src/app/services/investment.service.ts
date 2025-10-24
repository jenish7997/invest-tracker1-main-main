
import { Injectable, inject } from '@angular/core';
import { Firestore, collection, collectionData, doc, setDoc, addDoc, query, where, getDocs, Timestamp, orderBy, getDoc } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { Transaction, Investor, MonthlyRate } from '../models';

@Injectable({
  providedIn: 'root'
})
export class InvestmentService {
  private firestore: Firestore = inject(Firestore);

  listInvestors(): Observable<Investor[]> {
    const investorsCollection = collection(this.firestore, 'investors');
    return collectionData(investorsCollection, { idField: 'id' }) as Observable<Investor[]>;
  }

  addTransaction(transactionData: Omit<Transaction, 'id'>): Promise<any> {
    const transactionsCollection = collection(this.firestore, 'transactions');
    return addDoc(transactionsCollection, transactionData);
  }

  async computeBalances(investorId: string, investorName?: string, startMonthKey?: string, endMonthKey?: string): Promise<any[]> {
    const transactionsCollection = collection(this.firestore, 'transactions');
    
    let constraints = [
      where('investorId', '==', investorId),
      orderBy('date')
    ];

    const q = query(collection(this.firestore, 'transactions'), ...constraints);
    
    const querySnapshot = await getDocs(q);
    
    const allTransactions = querySnapshot.docs.map(doc => {
      const data = doc.data() as Transaction;
      return {
        ...data,
        date: (data.date as unknown as Timestamp).toDate()
      };
    });

    const startDate = startMonthKey ? new Date(startMonthKey + '-01') : null;
    const endDate = endMonthKey ? new Date(endMonthKey + '-28') : null;

    const filteredTransactions = allTransactions.filter(t => {
      const transactionDate = t.date;
      if (startDate && transactionDate < startDate) return false;
      if (endDate && transactionDate > endDate) return false;
      return true;
    });

    // Get all monthly rates
    const ratesQuery = query(collection(this.firestore, 'rates'), orderBy('monthKey'));
    const ratesSnapshot = await getDocs(ratesQuery);
    const monthlyRates = new Map<string, number>();
    
    ratesSnapshot.docs.forEach(doc => {
      const data = doc.data() as MonthlyRate;
      monthlyRates.set(data.monthKey, data.rate);
    });

    // Create a map of transactions by month for easier lookup
    const transactionsByMonth = new Map<string, any[]>();
    filteredTransactions.forEach(t => {
      const monthKey = this.getMonthKey(t.date);
      if (!transactionsByMonth.has(monthKey)) {
        transactionsByMonth.set(monthKey, []);
      }
      transactionsByMonth.get(monthKey)!.push(t);
    });

    // Combine transactions and generate interest entries for missing months
    const allTransactionsWithInterest: any[] = [];
    let balance = 0;
    let currentDate = filteredTransactions.length > 0 ? filteredTransactions[0].date : new Date();
    
    // If we have transactions, start from the first transaction date
    // Otherwise, start from the earliest rate date
    if (filteredTransactions.length === 0 && monthlyRates.size > 0) {
      const earliestMonth = Array.from(monthlyRates.keys()).sort()[0];
      currentDate = new Date(earliestMonth + '-01');
    }

    // Sort all months (both from transactions and rates)
    const allMonths = new Set<string>();
    filteredTransactions.forEach(t => allMonths.add(this.getMonthKey(t.date)));
    monthlyRates.forEach((rate, monthKey) => allMonths.add(monthKey));
    
    const sortedMonths = Array.from(allMonths).sort();

    // Process transactions month by month
    sortedMonths.forEach(monthKey => {
      // First, process all actual transactions for this month
      const monthTransactions = transactionsByMonth.get(monthKey) || [];
      
      monthTransactions.forEach(t => {
        if (t.type === 'invest' || t.type === 'deposit' || t.type === 'interest') {
          balance += t.amount;
        } else if (t.type === 'withdraw') {
          balance -= t.amount;
        }
        
        allTransactionsWithInterest.push({
          ...t,
          balance: balance,
          date: t.date.toLocaleDateString()
        });
      });

      // Check if there's a rate for this month but no interest transaction
      if (monthlyRates.has(monthKey)) {
        const hasInterestTransaction = monthTransactions.some(t => t.type === 'interest');
        
        // If there's no interest transaction but there's a balance and a rate, create a synthetic interest entry
        if (!hasInterestTransaction && balance > 0) {
          const rate = monthlyRates.get(monthKey)!;
          const interestAmount = balance * rate;
          
          // Get the last day of the month
          const [year, month] = monthKey.split('-').map(Number);
          const lastDayOfMonth = new Date(year, month, 0);
          
          balance += interestAmount;
          
          allTransactionsWithInterest.push({
            investorId: investorId,
            investorName: investorName || '',
            date: lastDayOfMonth.toLocaleDateString(),
            type: 'interest',
            amount: interestAmount,
            balance: balance,
            isSynthetic: true // Mark as synthetic for potential future use
          });
        }
      }
    });

    // Sort by date
    allTransactionsWithInterest.sort((a, b) => {
      const dateA = typeof a.date === 'string' ? new Date(a.date) : a.date;
      const dateB = typeof b.date === 'string' ? new Date(b.date) : b.date;
      return dateA.getTime() - dateB.getTime();
    });
    
    return allTransactionsWithInterest;
  }

  private getMonthKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }
  
  async getTransactionsByInvestor(investorId: string): Promise<Transaction[]> {
    const transactionsCollection = collection(this.firestore, 'transactions');
    const q = query(
      transactionsCollection, 
      where('investorId', '==', investorId),
      orderBy('date', 'asc')
    );
    const querySnapshot = await getDocs(q);
    
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      date: (doc.data()['date'] as unknown as Timestamp).toDate()
    })) as Transaction[];
  }

  listRates(): Observable<MonthlyRate[]> {
    const ratesCollection = collection(this.firestore, 'rates');
    return collectionData(ratesCollection, { idField: 'id' }) as Observable<MonthlyRate[]>;
  }

  setMonthlyRate(rate: any): Promise<void> {
    const ratesDoc = doc(this.firestore, 'rates', rate.monthKey);
    return setDoc(ratesDoc, rate, { merge: true });
  }

  listTransactionsByInvestor(investorId: string): Observable<Transaction[]> {
    const transactionsCollection = collection(this.firestore, 'transactions');
    const q = query(transactionsCollection, where('investorId', '==', investorId));
    return collectionData(q, { idField: 'id' }) as Observable<Transaction[]>;
  }
}
