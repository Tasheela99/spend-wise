/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AppBar,
  Avatar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  createTheme,
  CssBaseline,
  Divider,
  Drawer,
  Grid,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Modal,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ThemeProvider,
  Toolbar,
  Typography
} from '@mui/material';
import { endOfMonth, format, isWithinInterval, parseISO, startOfMonth } from 'date-fns';
import { onAuthStateChanged, User } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, updateDoc, where } from 'firebase/firestore';
import {
  Target,
  Users
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import {
  MdAccountBalanceWallet,
  MdAdd,
  MdArrowDownward,
  MdArrowUpward,
  MdCheck,
  MdClose,
  MdDashboard,
  MdDelete,
  MdGroupAdd,
  MdHistory,
  MdLogout,
  MdMail,
  MdOutlinePieChart,
  MdPeople,
  MdReceipt,
  MdTrackChanges
} from 'react-icons/md';
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { auth, db, handleFirestoreError, logout, OperationType, signIn, syncUserProfile } from './firebase';
import { formatCurrency } from './lib/utils';
import { requestNotificationPermission, scheduleReminders } from './services/notificationService';
import { Budget, Expense, EXPENSE_CATEGORIES, ExpenseCategory, Group, Invitation } from './types';

const theme = createTheme({
  palette: {
    primary: {
      main: '#0d9488', // Teal
      dark: '#115e59',
      light: '#2dd4bf',
    },
    secondary: {
      main: '#10b981', // Emerald
    },
    background: {
      default: '#f8fafc',
    },
  },
  typography: {
    fontFamily: '"Inter", sans-serif',
    h1: { fontFamily: '"Outfit", sans-serif', fontWeight: 700 },
    h2: { fontFamily: '"Outfit", sans-serif', fontWeight: 700 },
    h3: { fontFamily: '"Outfit", sans-serif', fontWeight: 700 },
    h4: { fontFamily: '"Outfit", sans-serif', fontWeight: 700 },
    h5: { fontFamily: '"Outfit", sans-serif', fontWeight: 700 },
    h6: { fontFamily: '"Outfit", sans-serif', fontWeight: 700 },
  },
  shape: {
    borderRadius: 8,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          textTransform: 'none',
          fontWeight: 600,
        },
        contained: {
          boxShadow: 'none',
          '&:hover': {
            boxShadow: '0 4px 12px rgba(13, 148, 136, 0.2)',
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          boxShadow: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 12,
        },
      },
    },
  },
});

function getExpenseSplitCount(expense: Expense, groups: Group[]) {
  if (!expense.groupId) return 1;
  if (typeof expense.splitCount === 'number' && expense.splitCount > 0) return expense.splitCount;
  const groupMemberCount = groups.find(g => g.id === expense.groupId)?.members?.length;
  return Math.max(1, groupMemberCount ?? 1);
}

function getExpenseShareAmount(expense: Expense, groups: Group[]) {
  if (!expense.groupId) return expense.amount;
  return expense.amount / getExpenseSplitCount(expense, groups);
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'expenses' | 'budget' | 'groups'>('dashboard');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
      if (u) {
        syncUserProfile(u);
        requestNotificationPermission().then(granted => {
          if (granted) {
            scheduleReminders();
          }
        });
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    // Expenses: personal + group expenses
    const personalExpensesQuery = query(
      collection(db, 'expenses'),
      where('userId', '==', user.uid),
      orderBy('date', 'desc')
    );

    const budgetsQuery = query(
      collection(db, 'budgets'),
      where('userId', '==', user.uid)
    );

    const groupsQuery = query(
      collection(db, 'groups'),
      where('members', 'array-contains', user.uid)
    );

    const invitationsQuery = query(
      collection(db, 'invitations'),
      where('inviteeEmail', '==', user.email),
      where('status', '==', 'pending')
    );

    const unsubExpenses = onSnapshot(personalExpensesQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Expense));
      setExpenses(data);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'expenses'));

    const unsubBudgets = onSnapshot(budgetsQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Budget));
      setBudgets(data);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'budgets'));

    const unsubGroups = onSnapshot(groupsQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Group));
      setGroups(data);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'groups'));

    const unsubInvitations = onSnapshot(invitationsQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Invitation));
      setInvitations(data);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'invitations'));

    return () => {
      unsubExpenses();
      unsubBudgets();
      unsubGroups();
      unsubInvitations();
    };
  }, [user]);

  // Derived: Shared expenses from groups
  useEffect(() => {
    if (!user || groups.length === 0) return;

    const groupIds = groups.map(g => g.id);
    const unsubShared: (() => void)[] = [];

    groupIds.forEach(gid => {
      const q = query(
        collection(db, 'expenses'),
        where('groupId', '==', gid),
        orderBy('date', 'desc')
      );
      const unsub = onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Expense));
        setExpenses(prev => {
          const others = prev.filter(e => e.groupId !== gid);
          return [...others, ...data].sort((a,b) => b.date.localeCompare(a.date));
        });
      }, (err) => handleFirestoreError(err, OperationType.LIST, `expenses?groupId=${gid}`));
      unsubShared.push(unsub);
    });

    return () => unsubShared.forEach(u => u());
  }, [user, groups]);

  if (loading) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box sx={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center' }}>
          <CircularProgress color="inherit" />
        </Box>
      </ThemeProvider>
    );
  }

  if (!user) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box 
          sx={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'center', 
            justifyContent: 'center', 
            minHeight: '100vh', 
            bgcolor: 'background.default',
            p: 3
          }}
        >
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Box 
              sx={{ 
                bgcolor: 'white', 
                p: { xs: 4, md: 6 }, 
                borderRadius: 4, 
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.05)', 
                textAlign: 'center',
                maxWidth: 400,
                width: '100%',
                border: '1px solid',
                borderColor: 'divider',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <Box 
                sx={{ 
                  borderRadius: 3, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  mx: 'auto', 
                  mb: 3,
                  width: 64,
                  height: 64,
                  transform: 'rotate(-6deg)',
                  color: 'white'
                }}
                className="gradient-teal"
              >
                <MdAccountBalanceWallet size={32} />
              </Box>
              <Typography variant="h4" sx={{ mb: 1, fontWeight: 700 }}>SpendWise</Typography>
              <Typography variant="body1" sx={{ color: 'text.secondary', mb: 4 }}>
                Take control of your daily expenses and master your budget with ease.
              </Typography>
              <Button
                variant="contained"
                fullWidth
                size="large"
                startIcon={<Avatar src="https://www.google.com/favicon.ico" sx={{ width: 16, height: 16 }} />}
                onClick={signIn}
                sx={{ py: 1.5, borderRadius: 4, textTransform: 'none', fontWeight: 600 }}
              >
                Continue with Google
              </Button>
            </Box>
          </motion.div>
        </Box>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <AppBar position="fixed" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1, bgcolor: 'white', color: 'text.primary', boxShadow: 'none', borderBottom: '1px solid', borderColor: 'divider' }}>
          <Toolbar>
            <Box sx={{ display: 'flex', alignItems: 'center', flexGrow: 1 }}>
              <Box 
                sx={{ 
                  borderRadius: 1.5, 
                  p: 0.5, 
                  mr: 1, 
                  display: 'flex',
                  color: 'white'
                }}
                className="gradient-teal"
              >
                <MdAccountBalanceWallet size={20} />
              </Box>
              <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: -0.5, color: 'primary.main' }}>SpendWise</Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Typography variant="body2" sx={{ display: { xs: 'none', md: 'block' }, fontWeight: 500 }}>
                {user.displayName}
              </Typography>
              <Avatar src={user.photoURL || ''} sx={{ width: 32, height: 32, borderRadius: 1.5 }} />
              <IconButton onClick={logout} size="small">
                <MdLogout size={20} />
              </IconButton>
            </Box>
          </Toolbar>
        </AppBar>

        <Box sx={{ display: 'flex', flexGrow: 1 }}>
          <Drawer
            variant="permanent"
            sx={{
              width: 240,
              flexShrink: 0,
              [`& .MuiDrawer-paper`]: { 
                width: 240, 
                boxSizing: 'border-box', 
                borderRight: '1px solid', 
                borderColor: 'divider',
                display: { xs: 'none', lg: 'block' }
              },
              display: { xs: 'none', lg: 'block' }
            }}
          >
            <Toolbar />
            <Box sx={{ overflow: 'auto', p: 2 }}>
              <List>
                <ListItem disablePadding>
                  <ListItemButton 
                    onClick={() => setActiveTab('dashboard')} 
                    sx={{ borderRadius: 2, mb: 0.5, bgcolor: activeTab === 'dashboard' ? 'primary.main' : 'transparent', color: activeTab === 'dashboard' ? 'white' : 'text.primary', '&:hover': { bgcolor: activeTab === 'dashboard' ? 'primary.dark' : 'rgba(0,0,0,0.04)' } }}
                  >
                    <ListItemIcon sx={{ minWidth: 40, color: activeTab === 'dashboard' ? 'white' : 'inherit' }}>
                      <MdDashboard size={20} />
                    </ListItemIcon>
                    <ListItemText sx={{ '& .MuiTypography-root': { fontWeight: 600, fontSize: '0.9rem' } }} primary="OVERVIEW" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton 
                    onClick={() => setActiveTab('expenses')} 
                    sx={{ borderRadius: 2, mb: 0.5, bgcolor: activeTab === 'expenses' ? 'primary.main' : 'transparent', color: activeTab === 'expenses' ? 'white' : 'text.primary', '&:hover': { bgcolor: activeTab === 'expenses' ? 'primary.dark' : 'rgba(0,0,0,0.04)' } }}
                  >
                    <ListItemIcon sx={{ minWidth: 40, color: activeTab === 'expenses' ? 'white' : 'inherit' }}>
                      <MdReceipt size={20} />
                    </ListItemIcon>
                    <ListItemText sx={{ '& .MuiTypography-root': { fontWeight: 600, fontSize: '0.9rem' } }} primary="EXPENSES" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton 
                    onClick={() => setActiveTab('budget')} 
                    sx={{ borderRadius: 2, mb: 0.5, bgcolor: activeTab === 'budget' ? 'primary.main' : 'transparent', color: activeTab === 'budget' ? 'white' : 'text.primary', '&:hover': { bgcolor: activeTab === 'budget' ? 'primary.dark' : 'rgba(0,0,0,0.04)' } }}
                  >
                    <ListItemIcon sx={{ minWidth: 40, color: activeTab === 'budget' ? 'white' : 'inherit' }}>
                      <MdTrackChanges size={20} />
                    </ListItemIcon>
                    <ListItemText sx={{ '& .MuiTypography-root': { fontWeight: 600, fontSize: '0.9rem' } }} primary="BUDGETS" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton 
                    onClick={() => setActiveTab('groups')} 
                    sx={{ borderRadius: 2, mb: 0.5, bgcolor: activeTab === 'groups' ? 'primary.main' : 'transparent', color: activeTab === 'groups' ? 'white' : 'text.primary', '&:hover': { bgcolor: activeTab === 'groups' ? 'primary.dark' : 'rgba(0,0,0,0.04)' } }}
                  >
                    <ListItemIcon sx={{ minWidth: 40, color: activeTab === 'groups' ? 'white' : 'inherit' }}>
                      <MdPeople size={20} />
                    </ListItemIcon>
                    <ListItemText 
                      sx={{ '& .MuiTypography-root': { fontWeight: 600, fontSize: '0.9rem' } }} 
                      primary="GROUPS" 
                    />
                    {invitations.length > 0 && (
                      <Chip 
                        label={invitations.length} 
                        size="small" 
                        color="secondary" 
                        sx={{ height: 18, fontSize: '0.65rem', fontWeight: 800 }} 
                      />
                    )}
                  </ListItemButton>
                </ListItem>
              </List>
            </Box>
          </Drawer>

          <Box component="main" sx={{ flexGrow: 1, p: { xs: 1.5, sm: 2, md: 4, lg: 6 }, pb: { xs: 10, lg: 6 }, minHeight: '100vh', width: '100%', bgcolor: 'background.default' }}>
            <Toolbar />
            <Container maxWidth="lg" sx={{ p: 0 }}>
              <AnimatePresence mode="wait">
                {activeTab === 'dashboard' && (
                  <DashboardView 
                    key="dashboard"
                    expenses={expenses} 
                    budgets={budgets} 
                    groups={groups}
                    user={user} 
                  />
                )}
                {activeTab === 'expenses' && (
                  <ExpensesView 
                    key="expenses"
                    expenses={expenses} 
                    user={user} 
                    groups={groups}
                  />
                )}
                {activeTab === 'budget' && (
                  <BudgetView 
                    key="budget"
                    budgets={budgets} 
                    expenses={expenses}
                    groups={groups}
                    user={user} 
                  />
                )}
                {activeTab === 'groups' && (
                  <GroupsView 
                    key="groups"
                    user={user}
                    groups={groups}
                    invitations={invitations}
                    expenses={expenses}
                  />
                )}
              </AnimatePresence>
            </Container>
          </Box>
        </Box>

        <Paper sx={{ position: 'fixed', bottom: 0, left: 0, right: 0, display: { lg: 'none' }, borderTop: '1px solid', borderColor: 'divider', zIndex: 1000 }} elevation={0}>
          <BottomNavigation
            showLabels
            value={activeTab}
            onChange={(_, newValue) => setActiveTab(newValue)}
            sx={{ height: 64 }}
          >
            <BottomNavigationAction value="dashboard" label="Overview" icon={<MdDashboard size={24} />} />
            <BottomNavigationAction value="expenses" label="Expenses" icon={<MdReceipt size={24} />} />
            <BottomNavigationAction value="budget" label="Budgets" icon={<MdTrackChanges size={24} />} />
            <BottomNavigationAction value="groups" label="Groups" icon={<Users size={24} />} />
          </BottomNavigation>
        </Paper>
      </Box>
    </ThemeProvider>
  );
}

// --- Views ---

function DashboardView({ expenses, budgets, groups, user }: { expenses: Expense[], budgets: Budget[], groups: Group[], user: User }) {
  const currentMonth = format(new Date(), 'yyyy-MM');
  const thisMonthExpenses = expenses.filter(e => e.date.startsWith(currentMonth));
  const totalSpent = thisMonthExpenses.reduce((sum, e) => sum + getExpenseShareAmount(e, groups), 0);
  
  const totalBudget = budgets.find(b => b.category === 'all' && b.month === currentMonth)?.amount || 0;
  const budgetRemaining = totalBudget - totalSpent;
  const budgetProgress = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

  const categoryData = EXPENSE_CATEGORIES.map(cat => ({
    name: cat,
    value: thisMonthExpenses.filter(e => e.category === cat).reduce((sum, e) => sum + getExpenseShareAmount(e, groups), 0)
  })).filter(d => d.value > 0);

  const COLORS = ['#0d9488', '#14b8a6', '#2dd4bf', '#10b981', '#34d399', '#059669', '#99f6e4'];

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
    >
      <Grid container spacing={2} sx={{ mb: 4 }}>
        <Grid size={{ xs: 12, md: 4 }}>
          <StatCard 
            label="Spent this month"
            value={formatCurrency(totalSpent)}
            subValue="Total outward flow"
            trend="up"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <StatCard 
            label="Budget Status"
            value={totalBudget > 0 ? `${Math.round(budgetProgress)}%` : 'No Budget Set'}
            subValue={totalBudget > 0 ? `${formatCurrency(budgetRemaining)} left` : 'Set a budget to track'}
            trend={budgetProgress > 100 ? 'up' : 'down'}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <StatCard 
            label="Total Transactions"
            value={thisMonthExpenses.length.toString()}
            subValue="Recorded this month"
          />
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, border: '1px solid', borderColor: 'divider', boxShadow: 'none' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 3 }}>
              <MdOutlinePieChart size={24} color="#a1a1aa" />
              <Typography variant="h6">Spending by Category</Typography>
            </Box>
            <Box sx={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {categoryData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {categoryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <Box sx={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
                    No data for this month
                  </Typography>
                </Box>
              )}
            </Box>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, lg: 6 }}>
          <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, border: '1px solid', borderColor: 'divider', boxShadow: 'none' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 3 }}>
              <MdHistory size={24} color="#a1a1aa" />
              <Typography variant="h6">Recent Activity</Typography>
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {expenses.slice(0, 5).map(expense => (
                <Box key={expense.id} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', p: 2, borderRadius: 3, bgcolor: '#f9fafb' }}>
                  <Box sx={{ flexGrow: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{expense.category}</Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      {format(new Date(expense.date), 'MMM d, yyyy')}
                    </Typography>
                  </Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    {formatCurrency(getExpenseShareAmount(expense, groups))}
                  </Typography>
                </Box>
              ))}
              {expenses.length === 0 && (
                <Box sx={{ textAlign: 'center', py: 4 }}>
                  <Typography variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
                    No expenses recorded yet.
                  </Typography>
                </Box>
              )}
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </motion.div>
  );
}

function ExpensesView({ expenses, user, groups }: { expenses: Expense[], user: User, groups: Group[] }) {
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [formData, setFormData] = useState({
    amount: '',
    category: EXPENSE_CATEGORIES[0],
    date: format(new Date(), 'yyyy-MM-dd'),
    description: '',
    groupId: ''
  });

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const amount = parseFloat(formData.amount);
      const isShared = !!formData.groupId;
      const selectedGroup = isShared ? groups.find(g => g.id === formData.groupId) : undefined;
      const splitCount = isShared ? Math.max(1, selectedGroup?.members?.length ?? 1) : undefined;
      
      await addDoc(collection(db, 'expenses'), {
        amount,
        category: formData.category,
        date: formData.date,
        description: formData.description,
        userId: user.uid,
        groupId: formData.groupId || null,
        isShared,
        ...(splitCount ? { splitCount } : {})
      });
      setShowAddDialog(false);
      setFormData({
        amount: '',
        category: EXPENSE_CATEGORIES[0],
        date: format(new Date(), 'yyyy-MM-dd'),
        description: '',
        groupId: ''
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'expenses');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'expenses', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'expenses');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 700, fontSize: { xs: '1.25rem', md: '1.5rem' } }}>Transactions</Typography>
          <Button
            variant="contained"
            size="small"
            startIcon={<MdAdd />}
            onClick={() => setShowAddDialog(true)}
            className="gradient-teal"
            sx={{ 
              borderRadius: 2, 
              color: 'white',
              textTransform: 'none', 
              fontWeight: 600,
              px: { xs: 2, md: 3 },
              py: { xs: 0.8, md: 1 }
            }}
          >
            Add Expense
          </Button>
      </Box>

      {/* Desktop Table */}
      <TableContainer component={Paper} sx={{ display: { xs: 'none', md: 'block' }, borderRadius: 2, border: '1px solid', borderColor: 'divider', boxShadow: 'none', overflow: 'hidden' }}>
        <Table>
          <TableHead sx={{ bgcolor: '#f9fafb' }}>
            <TableRow>
              <TableCell sx={{ fontWeight: 800, color: 'text.secondary', fontSize: '0.7rem', letterSpacing: 1 }}>DATE</TableCell>
              <TableCell sx={{ fontWeight: 800, color: 'text.secondary', fontSize: '0.7rem', letterSpacing: 1 }}>CATEGORY</TableCell>
              <TableCell sx={{ fontWeight: 800, color: 'text.secondary', fontSize: '0.7rem', letterSpacing: 1 }}>DESCRIPTION</TableCell>
              <TableCell align="right" sx={{ fontWeight: 800, color: 'text.secondary', fontSize: '0.7rem', letterSpacing: 1 }}>AMOUNT</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {expenses.map(expense => (
              <TableRow key={expense.id} hover>
                <TableCell sx={{ fontWeight: 600, fontSize: '0.85rem' }}>{format(new Date(expense.date), 'MMM d, yyyy')}</TableCell>
                <TableCell>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip label={expense.category} size="small" sx={{ fontWeight: 800, borderRadius: 1.5, bgcolor: '#f3f4f6', height: 20, fontSize: '0.65rem' }} />
                    {expense.groupId && (
                      <Chip 
                        label="Community" 
                        size="small" 
                        variant="outlined"
                        color="primary"
                        sx={{ fontWeight: 800, borderRadius: 1.5, height: 20, fontSize: '0.55rem', borderStyle: 'dashed' }} 
                      />
                    )}
                  </Box>
                </TableCell>
                <TableCell sx={{ color: 'text.secondary', fontSize: '0.85rem' }}>{expense.description || '-'}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 800, fontFamily: '"Outfit", sans-serif' }}>{formatCurrency(getExpenseShareAmount(expense, groups))}</TableCell>
                <TableCell align="right">
                  <IconButton onClick={() => handleDelete(expense.id)} size="small" color="error">
                    <MdDelete size={18} />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
            {expenses.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 6, fontStyle: 'italic', color: 'text.secondary' }}>
                  No transactions found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Mobile view list */}
      <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.5 }}>
        {expenses.map(expense => (
          <Paper 
            key={expense.id} 
            sx={{ 
              p: 2, 
              borderRadius: 3, 
              border: '1px solid', 
              borderColor: 'divider', 
              boxShadow: 'none',
              bgcolor: 'white'
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1.5 }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                  <Chip 
                    label={expense.category} 
                    size="small" 
                    sx={{ fontWeight: 800, borderRadius: 1, bgcolor: 'primary.main', color: 'white', height: 18, fontSize: '0.55rem' }} 
                  />
                  {expense.groupId && (
                    <Chip 
                      label="Community Split" 
                      size="small" 
                      color="secondary"
                      sx={{ fontWeight: 800, borderRadius: 1, height: 18, fontSize: '0.55rem', color: 'white' }} 
                    />
                  )}
                </Box>
                <Typography variant="body2" sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                  {format(new Date(expense.date), 'MMM d, yyyy')}
                </Typography>
              </Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, fontFamily: '"Outfit", sans-serif' }}>
                {formatCurrency(getExpenseShareAmount(expense, groups))}
              </Typography>
            </Box>
            <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.8rem', mb: 1, minHeight: '1.2rem' }}>
              {expense.description || 'No description'}
            </Typography>
            <Divider sx={{ mb: 1.5, borderStyle: 'dashed' }} />
            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button 
                size="small" 
                color="error" 
                startIcon={<MdDelete size={16} />}
                onClick={() => handleDelete(expense.id)}
                sx={{ fontSize: '0.7rem', fontWeight: 700, p: 0 }}
              >
                REMOVE
              </Button>
            </Box>
          </Paper>
        ))}
        {expenses.length === 0 && (
          <Box sx={{ py: 8, textAlign: 'center' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
              No transactions recorded yet.
            </Typography>
          </Box>
        )}
      </Box>

      <Modal open={showAddDialog} onClose={() => setShowAddDialog(false)}>
        <Box sx={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: { xs: '90%', sm: 400 },
          bgcolor: 'background.paper',
          borderRadius: 4,
          boxShadow: 24,
          p: 4,
          border: '1px solid',
          borderColor: 'divider'
        }}>
          <Typography variant="h6" sx={{ mb: 3, fontWeight: 700 }}>Record New Expense</Typography>
          <form onSubmit={handleAddExpense}>
            <Stack spacing={3}>
              <TextField
                label="Amount"
                type="number"
                fullWidth
                required
                value={formData.amount}
                onChange={e => setFormData({ ...formData, amount: e.target.value })}
              />
              <TextField
                select
                label="Category"
                fullWidth
                value={formData.category}
                onChange={e => setFormData({ ...formData, category: e.target.value as ExpenseCategory })}
              >
                {EXPENSE_CATEGORIES.map(cat => (
                  <MenuItem key={cat} value={cat}>{cat}</MenuItem>
                ))}
              </TextField>
              <TextField
                label="Date"
                type="date"
                fullWidth
                slotProps={{ inputLabel: { shrink: true } }}
                value={formData.date}
                onChange={e => setFormData({ ...formData, date: e.target.value })}
              />
              <TextField
                label="Description"
                fullWidth
                value={formData.description}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
              />
              <TextField
                select
                label="Share with Community"
                fullWidth
                value={formData.groupId}
                onChange={e => setFormData({ ...formData, groupId: e.target.value })}
                helperText="Splits individual share equally with members"
              >
                <MenuItem value="">Personal Only</MenuItem>
                {groups.map(g => (
                  <MenuItem key={g.id} value={g.id}>{g.name}</MenuItem>
                ))}
              </TextField>
              <Box sx={{ display: 'flex', gap: 2, pt: 2 }}>
                <Button fullWidth onClick={() => setShowAddDialog(false)} sx={{ bgcolor: '#f3f4f6', color: 'text.secondary', textTransform: 'none' }}>
                  Cancel
                </Button>
                <Button fullWidth type="submit" variant="contained" className="gradient-teal" sx={{ color: 'white' }}>
                  Save Transaction
                </Button>
              </Box>
            </Stack>
          </form>
        </Box>
      </Modal>
    </motion.div>
  );
}

function BudgetView({ budgets, expenses, groups, user }: { budgets: Budget[], expenses: Expense[], groups: Group[], user: User }) {
  const currentMonth = format(new Date(), 'yyyy-MM');
  const [showAddModal, setShowAddModal] = useState(false);
  const [formData, setFormData] = useState({
    amount: '',
    category: 'all' as string,
  });

  const categoryBudgets = budgets.filter(b => b.month === currentMonth);
  const totalBudget = categoryBudgets.find(b => b.category === 'all')?.amount || 0;

  const handleSetBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const existing = budgets.find(b => b.category === formData.category && b.month === currentMonth);
      const data = {
        amount: parseFloat(formData.amount),
        category: formData.category,
        month: currentMonth,
        userId: user.uid
      };

      if (existing) {
        await updateDoc(doc(db, 'budgets', existing.id), data);
      } else {
        await addDoc(collection(db, 'budgets'), data);
      }
      setShowAddModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'budgets');
    }
  };

  const calculateUsed = (category: string) => {
    const start = startOfMonth(new Date());
    const end = endOfMonth(new Date());
    return expenses
      .filter(e => {
        const d = parseISO(e.date);
        const matchesDate = isWithinInterval(d, { start, end });
        const matchesCategory = category === 'all' ? true : e.category === category;
        return matchesDate && matchesCategory;
      })
      .reduce((sum, e) => sum + getExpenseShareAmount(e, groups), 0);
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 700, fontSize: { xs: '1.25rem', md: '1.5rem' } }}>Monthly Budgets</Typography>
        <Button
          variant="contained"
          size="small"
          startIcon={<Target size={18} />}
          onClick={() => setShowAddModal(true)}
          className="gradient-teal"
          sx={{ 
            borderRadius: 2, 
            color: 'white',
            textTransform: 'none', 
            fontWeight: 600,
            px: { xs: 2, md: 3 },
            py: { xs: 0.8, md: 1 }
          }}
        >
          Set Budget
        </Button>
      </Box>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: { xs: 2.5, sm: 3, md: 4 }, borderRadius: 3, bgcolor: 'primary.main', color: 'white', boxShadow: 'none', border: '1px solid', borderColor: 'primary.main' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: { xs: 2, md: 4 } }}>
              <Typography variant="overline" sx={{ opacity: 0.8, fontWeight: 800, letterSpacing: 1.5, fontSize: { xs: '0.65rem', md: '0.75rem' } }}>Overall Monthly Limit</Typography>
              <MdAccountBalanceWallet size={24} />
            </Box>
            <Typography variant="h2" sx={{ fontWeight: 800, mb: 4, fontFamily: '"Outfit", sans-serif', fontSize: { xs: '2rem', sm: '2.5rem', md: '3.75rem' }, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {formatCurrency(totalBudget)}
            </Typography>
            <Box sx={{ mb: 1 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="caption" sx={{ fontWeight: 800, opacity: 0.8, letterSpacing: 1 }}>USAGE</Typography>
                <Typography variant="caption" sx={{ fontWeight: 800 }}>{Math.round((calculateUsed('all') / (totalBudget || 1)) * 100)}%</Typography>
              </Box>
              <Box sx={{ width: '100%', bgcolor: 'rgba(255,255,255,0.1)', height: 4, borderRadius: 2, overflow: 'hidden' }}>
                <Box 
                  sx={{ 
                    width: `${Math.min((calculateUsed('all') / (totalBudget || 1)) * 100, 100)}%`,
                    height: '100%',
                    bgcolor: calculateUsed('all') > totalBudget ? '#ef4444' : 'white',
                    transition: 'width 0.5s ease-out'
                  }} 
                />
              </Box>
            </Box>
            <Typography variant="caption" sx={{ display: 'block', textAlign: 'right', opacity: 0.8, fontWeight: 600 }}>
              Spent {formatCurrency(calculateUsed('all'))} of {formatCurrency(totalBudget)}
            </Typography>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: { xs: 2.5, md: 3 }, borderRadius: 3, border: '1px solid', borderColor: 'divider', boxShadow: 'none' }}>
            <Typography variant="h6" sx={{ mb: 3, fontWeight: 700 }}>Category Caps</Typography>
            <Stack spacing={3} sx={{ maxHeight: 300, overflowY: 'auto', pr: 1 }}>
              {categoryBudgets.filter(b => b.category !== 'all').map(budget => {
                const used = calculateUsed(budget.category);
                const percent = (used / budget.amount) * 100;
                return (
                  <Box key={budget.id}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 1, mb: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, fontSize: { xs: '0.75rem', md: '0.875rem' }, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{budget.category}</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 800, fontFamily: '"Outfit", sans-serif', fontSize: { xs: '0.8rem', md: '0.875rem' }, flexShrink: 0 }}>{formatCurrency(budget.amount)}</Typography>
                    </Box>
                    <Box sx={{ width: '100%', bgcolor: '#f3f4f6', height: 4, borderRadius: 2, overflow: 'hidden' }}>
                      <Box 
                        sx={{ 
                          width: `${Math.min(percent, 100)}%`,
                          height: '100%',
                          bgcolor: percent > 100 ? '#ef4444' : 'primary.main',
                          transition: 'width 0.5s ease-out'
                        }} 
                      />
                    </Box>
                  </Box>
                );
              })}
              {categoryBudgets.filter(b => b.category !== 'all').length === 0 && (
                <Box sx={{ textAlign: 'center', py: 6 }}>
                  <Typography variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
                    No category budgets set.
                  </Typography>
                </Box>
              )}
            </Stack>
          </Paper>
        </Grid>
      </Grid>

      <Modal open={showAddModal} onClose={() => setShowAddModal(false)}>
        <Box sx={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: { xs: '90%', sm: 400 },
          bgcolor: 'background.paper',
          borderRadius: 4,
          boxShadow: 24,
          p: 4,
          border: '1px solid',
          borderColor: 'divider'
        }}>
          <Typography variant="h6" sx={{ mb: 3, fontWeight: 700 }}>Manage Budget</Typography>
          <form onSubmit={handleSetBudget}>
            <Stack spacing={3}>
              <TextField
                select
                label="Category"
                fullWidth
                value={formData.category}
                onChange={e => setFormData({ ...formData, category: e.target.value })}
              >
                <MenuItem value="all">Global (All Categories)</MenuItem>
                {EXPENSE_CATEGORIES.map(cat => (
                  <MenuItem key={cat} value={cat}>{cat}</MenuItem>
                ))}
              </TextField>
              <TextField
                label="Amount"
                type="number"
                fullWidth
                required
                value={formData.amount}
                onChange={e => setFormData({ ...formData, amount: e.target.value })}
              />
              <Box sx={{ display: 'flex', gap: 2, pt: 2 }}>
                <Button fullWidth onClick={() => setShowAddModal(false)} sx={{ bgcolor: '#f3f4f6', color: 'text.secondary', textTransform: 'none' }}>
                  Cancel
                </Button>
                <Button fullWidth type="submit" variant="contained" sx={{ textTransform: 'none' }}>
                  Set Budget
                </Button>
              </Box>
            </Stack>
          </form>
        </Box>
      </Modal>
    </motion.div>
  );
}

// --- Helper Components ---

function GroupsView({ user, groups, invitations, expenses }: { user: User, groups: Group[], invitations: Invitation[], expenses: Expense[] }) {
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [showInviteModal, setShowInviteModal] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'groups'), {
        name: groupName,
        createdBy: user.uid,
        members: [user.uid],
        createdAt: new Date().toISOString()
      });
      setShowCreateGroup(false);
      setGroupName('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'groups');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showInviteModal) return;
    try {
      const group = groups.find(g => g.id === showInviteModal);
      if (!group) return;

      await addDoc(collection(db, 'invitations'), {
        groupId: showInviteModal,
        groupName: group.name,
        inviteeEmail: inviteEmail,
        invitedBy: user.uid,
        invitedByEmail: user.email || '',
        invitedByName: user.displayName || 'Friend',
        status: 'pending',
        createdAt: new Date().toISOString()
      });
      setShowInviteModal(null);
      setInviteEmail('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'invitations');
    }
  };

  const handleInvitationAction = async (inviteId: string, action: 'accepted' | 'rejected') => {
    try {
      const invite = invitations.find(i => i.id === inviteId);
      if (!invite) return;

      if (action === 'accepted') {
        const groupDocRef = doc(db, 'groups', invite.groupId);
        const group = groups.find(g => g.id === invite.groupId);
        if (group && !group.members.includes(user.uid)) {
          await updateDoc(groupDocRef, {
            members: [...group.members, user.uid]
          });
        }
      }

      await updateDoc(doc(db, 'invitations', inviteId), { status: action });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'invitations');
    }
  };

  const calculateGroupTotal = (groupId: string) => {
    return expenses
      .filter(e => e.groupId === groupId)
      .reduce((sum, e) => sum + e.amount, 0);
  };

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>Communities</Typography>
        <Button 
          variant="contained" 
          startIcon={<MdGroupAdd />} 
          onClick={() => setShowCreateGroup(true)}
          className="gradient-teal"
          sx={{ color: 'white' }}
        >
          Create Group
        </Button>
      </Box>

      {invitations.length > 0 && (
        <Box sx={{ mb: 6 }}>
          <Typography variant="subtitle2" sx={{ mb: 2, color: 'primary.main', fontWeight: 800, letterSpacing: 1 }}>
            PENDING INVITATIONS ({invitations.length})
          </Typography>
          <Grid container spacing={2}>
            {invitations.map(invite => (
              <Grid size={{ xs: 12, md: 6 }} key={invite.id}>
                <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: '1px solid', borderColor: 'primary.light', bgcolor: '#f0fdfa' }}>
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>Join "{invite.groupName}"</Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>From {invite.invitedByName}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <IconButton size="small" color="primary" onClick={() => handleInvitationAction(invite.id, 'accepted')}>
                      <MdCheck />
                    </IconButton>
                    <IconButton size="small" color="error" onClick={() => handleInvitationAction(invite.id, 'rejected')}>
                      <MdClose />
                    </IconButton>
                  </Box>
                </Paper>
              </Grid>
            ))}
          </Grid>
        </Box>
      )}

      <Grid container spacing={3}>
        {groups.map(group => (
          <Grid size={{ xs: 12, md: 6, lg: 4 }} key={group.id}>
            <Card sx={{ height: '100%', borderColor: 'divider', border: '1px solid', boxShadow: 'none' }}>
              <Box sx={{ height: 64, bgcolor: 'primary.main', display: 'flex', alignItems: 'center', px: 3, className: 'gradient-teal' }}>
                <Typography variant="h6" sx={{ color: 'white', fontSize: '1rem', fontWeight: 700 }}>{group.name}</Typography>
              </Box>
              <CardContent sx={{ pt: 3 }}>
                <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800 }}>MEMBER COUNT</Typography>
                <Typography variant="h4" sx={{ fontWeight: 800, mb: 2 }}>{group.members.length}</Typography>
                
                <Box sx={{ mb: 3, p: 2, bgcolor: '#f1f5f9', borderRadius: 2 }}>
                  <Typography variant="caption" sx={{ display: 'block', mb: 0.5, color: 'text.secondary', fontWeight: 700 }}>TOTAL SHARED SPENT</Typography>
                  <Typography variant="h6" color="primary" sx={{ fontWeight: 800 }}>{formatCurrency(calculateGroupTotal(group.id))}</Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                    Individual share: {formatCurrency(calculateGroupTotal(group.id) / group.members.length)}
                  </Typography>
                </Box>

                <Button 
                  fullWidth 
                  variant="outlined" 
                  size="small" 
                  startIcon={<MdMail />}
                  onClick={() => setShowInviteModal(group.id)}
                  sx={{ borderColor: 'primary.main' }}
                >
                  Invite others via Email
                </Button>
              </CardContent>
            </Card>
          </Grid>
        ))}
        {groups.length === 0 && (
          <Grid size={12}>
            <Box sx={{ py: 10, textAlign: 'center', border: '2px dashed', borderColor: 'divider', borderRadius: 4, bgcolor: 'white' }}>
              <Users size={48} color="#94a3b8" style={{ marginBottom: 16 }} />
              <Typography variant="h6" sx={{ color: 'text.secondary', fontWeight: 700 }}>Start a Community</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>Split grocery bills, travel costs, or rent with your network.</Typography>
              <Button variant="contained" className="gradient-teal" onClick={() => setShowCreateGroup(true)}>Create Group</Button>
            </Box>
          </Grid>
        )}
      </Grid>

      <Modal open={showCreateGroup} onClose={() => setShowCreateGroup(false)}>
        <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: { xs: '90%', sm: 400 }, bgcolor: 'background.paper', p: 4, borderRadius: 3, border: '2px solid', borderColor: 'primary.main' }}>
          <Typography variant="h6" sx={{ mb: 3, fontWeight: 700 }}>Create Community</Typography>
          <form onSubmit={handleCreateGroup}>
            <TextField fullWidth label="Group Name" required value={groupName} onChange={e => setGroupName(e.target.value)} sx={{ mb: 3 }} />
            <Button fullWidth variant="contained" type="submit" className="gradient-teal">Initialize Group</Button>
          </form>
        </Box>
      </Modal>

      <Modal open={!!showInviteModal} onClose={() => setShowInviteModal(null)}>
        <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: { xs: '90%', sm: 400 }, bgcolor: 'background.paper', p: 4, borderRadius: 3, border: '2px solid', borderColor: 'primary.main' }}>
          <Typography variant="h6" sx={{ mb: 1, fontWeight: 700 }}>Invite Member</Typography>
          <Typography variant="body2" sx={{ mb: 3, color: 'text.secondary' }}>Enter their email to send a digital invitation.</Typography>
          <form onSubmit={handleInvite}>
            <TextField fullWidth type="email" label="Member Email" required value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} sx={{ mb: 3 }} />
            <Button fullWidth variant="contained" type="submit" className="gradient-teal">Send Invite</Button>
          </form>
        </Box>
      </Modal>
    </motion.div>
  );
}

function StatCard({ label, value, subValue, trend }: { label: string, value: string, subValue: string, trend?: 'up' | 'down' }) {
  return (
    <Card sx={{ border: '1px solid', borderColor: 'divider', boxShadow: 'none', position: 'relative', overflow: 'hidden' }}>
      <CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
        <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 800, letterSpacing: 1.5, fontSize: '0.65rem' }}>
          {label}
        </Typography>
        <Typography variant="h4" sx={{ my: 1, fontWeight: 800, fontFamily: '"Outfit", sans-serif', fontSize: { xs: '1.5rem', sm: '1.75rem', md: '2rem' } }}>
          {value}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          {trend === 'up' && <MdArrowUpward size={14} color="#ef4444" />}
          {trend === 'down' && <MdArrowDownward size={14} color="#10b981" />}
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
            {subValue}
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
}
