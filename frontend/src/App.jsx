import React, { useState, useEffect, useCallback } from 'react';

import Layout from './components/layout/Layout';
import Home from './pages/Home';
import Donors from './pages/Donors';
import Request from './pages/Request';
import AuthPage from './pages/auth';
import ControlPanel from './pages/adminpanel';
import HospitalPanel from './pages/HospitalPanel';
import BloodBankPanel from './pages/BloodBankPanel';
import Profile from './pages/Profile';

import * as api from './services/api';

// Normalize user role
const getUserRole = (user) => {
  return typeof user?.role === 'string'
    ? user.role.trim().toLowerCase()
    : 'donor';
};

const ADMIN_ROLES = ['admin', 'hospital', 'bloodbank'];

// URL to section mapping
const pathToSection = (path) => {
  const cleanPath =
    (path || '/').toLowerCase().replace(/\/+$/, '') || '/';

  const routes = {
    '/': 'home',
    '/home': 'home',
    '/login': 'auth_login',
    '/auth': 'auth_login',
    '/register': 'auth_login',
    '/signin': 'auth_login',
    '/request': 'request',
    '/donor': 'donors',
    '/donors': 'donors',
    '/profile': 'profile',
    '/controlpanel': 'controlpanel',
    '/admin': 'controlpanel',
    '/dashboard': 'controlpanel',
  };

  return routes[cleanPath] || 'home';
};

// Section to URL mapping
const sectionToPath = (section) => {
  const routes = {
    home: '/',
    auth_login: '/login',
    request: '/request',
    donors: '/donor',
    profile: '/profile',
    controlpanel: '/controlpanel',
  };

  return routes[section] || '/';
};

function App() {
  const [activeSection, setActiveSection] = useState(() =>
    pathToSection(window.location.pathname)
  );

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [userData, setUserData] = useState(null);
  const [donors, setDonors] = useState([]);

  // Navigation
  const navigateTo = useCallback((section) => {
    setActiveSection(section);

    const targetPath = sectionToPath(section);

    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }, []);

  // Fetch approved donors
  const fetchDonors = useCallback(async () => {
    try {
      const res = await api.getDonors();

      const donorsList = Array.isArray(res.data)
        ? res.data
        : res.data?.donors || [];

      setDonors(
        donorsList.filter(
          (donor) => donor.status === 'approved'
        )
      );
    } catch (error) {
      console.error('Error fetching donors:', error);
    }
  }, []);

  // Refresh authenticated user
  const refreshUserData = useCallback(async () => {
    try {
      const res = await api.getCurrentUser();

      const updatedUser = res.data?.user || res.data;

      if (updatedUser) {
        const normalizedUser = {
          ...updatedUser,
          role: getUserRole(updatedUser),
        };

        setUserData(normalizedUser);
      }
    } catch (error) {
      console.error('Error refreshing user data:', error);
    }
  }, []);

  // Login handler
  const handleLogin = useCallback((data, token) => {
    const normalizedUser = {
      ...data,
      role: getUserRole(data),
    };

    if (token) {
      api.setAccessToken(token);
    }

    setIsLoggedIn(true);
    setUserData(normalizedUser);

    if (ADMIN_ROLES.includes(normalizedUser.role)) {
      navigateTo('controlpanel');
    } else {
      navigateTo('profile');
    }
  }, [navigateTo]);

  // Logout handler
  const handleLogout = useCallback(() => {
    api.logout().catch((error) => {
      console.error('Logout error:', error);
    });

    api.clearAuthMemory();

    setIsLoggedIn(false);
    setUserData(null);

    navigateTo('home');
  }, [navigateTo]);

  // Restore authentication and handle OAuth callback
  useEffect(() => {
    let mounted = true;

    const initializeApp = async () => {
      try {
        const urlParams = new URLSearchParams(
          window.location.search
        );

        const token = urlParams.get('accesstoken');

        // Google OAuth callback
        if (token) {
          const user = {
            id: urlParams.get('id'),
            name: urlParams.get('name'),
            email: urlParams.get('email'),
            role: getUserRole({
              role: urlParams.get('role'),
            }),
            avatar: urlParams.get('avatar'),
            hospitalName: urlParams.get('hospitalName'),
            phone: urlParams.get('phone'),
            verified: urlParams.get('verified') === 'true',
          };

          api.setAccessToken(token);

          if (mounted) {
            setIsLoggedIn(true);
            setUserData(user);

            navigateTo(
              ADMIN_ROLES.includes(user.role)
                ? 'controlpanel'
                : 'profile'
            );
          }

          // Remove sensitive OAuth parameters from URL
          window.history.replaceState(
            null,
            '',
            sectionToPath(
              ADMIN_ROLES.includes(user.role)
                ? 'controlpanel'
                : 'profile'
            )
          );

          return;
        }

        // Restore session using HTTP-only refresh cookie
        const newToken = await api.refreshAccessToken();

        if (!mounted || !newToken) return;

        const res = await api.getCurrentUser();

        const freshUser = res.data?.user || res.data;

        if (!freshUser) return;

        const normalizedUser = {
          ...freshUser,
          role: getUserRole(freshUser),
        };

        if (mounted) {
          setIsLoggedIn(true);
          setUserData(normalizedUser);

          const currentSection = pathToSection(
            window.location.pathname
          );

          if (currentSection === 'home') {
            navigateTo(
              ADMIN_ROLES.includes(normalizedUser.role)
                ? 'controlpanel'
                : 'profile'
            );
          }
        }
      } catch (error) {
        console.error('Authentication restoration failed:', error);

        api.clearAuthMemory();

        if (mounted) {
          setIsLoggedIn(false);
          setUserData(null);
        }
      } finally {
        if (mounted) {
          setAuthLoading(false);
        }
      }
    };

    initializeApp();
    fetchDonors();

    // Browser Back / Forward navigation
    const handlePopState = () => {
      setActiveSection(
        pathToSection(window.location.pathname)
      );
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      mounted = false;

      window.removeEventListener(
        'popstate',
        handlePopState
      );
    };
  }, [fetchDonors, navigateTo]);

  // Navigation handlers
  const handleNavItemClick = (key) => {
    navigateTo(key);

    if (['home', 'donors', 'request'].includes(key)) {
      const scrollId = key === 'donors' ? 'donors' : key;

      setTimeout(() => {
        document.getElementById(scrollId)?.scrollIntoView({
          behavior: 'smooth',
        });
      }, 100);
    }
  };

  const handleFindDonor = () => {
    handleNavItemClick('donors');
  };

  const handleRequestBlood = () => {
    handleNavItemClick('request');
  };

  // Render role-based dashboard
  const renderDashboard = () => {
    const role = getUserRole(userData);

    const dashboardProps = {
      onLogout: handleLogout,
      userData,
      onRefreshDonors: fetchDonors,
      onRefreshUserData: refreshUserData,
    };

    switch (role) {
      case 'hospital':
        return <HospitalPanel {...dashboardProps} />;

      case 'bloodbank':
        return <BloodBankPanel {...dashboardProps} />;

      case 'admin':
        return <ControlPanel {...dashboardProps} />;

      default:
        return (
          <Profile
            userData={userData}
            onLogout={handleLogout}
          />
        );
    }
  };

  // Render application sections
  const renderAuthLoader = () => (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '60vh',
      gap: '12px',
      color: '#6c757d',
      fontSize: '0.95rem',
    }}>
      <div style={{
        width: '36px',
        height: '36px',
        border: '3px solid #f1f3f5',
        borderTopColor: '#dc3545',
        borderRadius: '50%',
        animation: 'spin 0.8s linear infinite',
      }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <span>Restoring session...</span>
    </div>
  );

  const renderSection = () => {
    switch (activeSection) {
      case 'auth_login':
        return authLoading ? renderAuthLoader() : <AuthPage onLogin={handleLogin} />;

      case 'profile':
        if (authLoading) return renderAuthLoader();
        return isLoggedIn
          ? (
              <Profile
                userData={userData}
                onLogout={handleLogout}
              />
            )
          : <AuthPage onLogin={handleLogin} />;

      case 'controlpanel':
        if (authLoading) return renderAuthLoader();
        return isLoggedIn
          ? renderDashboard()
          : <AuthPage onLogin={handleLogin} />;

      case 'request':
        return (
          <>
            <Home
              onFindDonor={handleFindDonor}
              onRequestBlood={handleRequestBlood}
            />

            <Request
              isLoggedIn={isLoggedIn}
              setActiveSection={navigateTo}
            />
          </>
        );

      case 'donors':
        return (
          <>
            <Home
              onFindDonor={handleFindDonor}
              onRequestBlood={handleRequestBlood}
            />

            <Donors donors={donors} />

            <Request
              isLoggedIn={isLoggedIn}
              setActiveSection={navigateTo}
            />
          </>
        );

      case 'home':
      default:
        return (
          <>
            <Home
              onFindDonor={handleFindDonor}
              onRequestBlood={handleRequestBlood}
            />

            <Donors donors={donors} />

            <Request
              isLoggedIn={isLoggedIn}
              setActiveSection={navigateTo}
            />
          </>
        );
    }
  };

  return (
    <Layout
      activeSection={activeSection}
      setActiveSection={navigateTo}
      isLoggedIn={isLoggedIn}
      authLoading={authLoading}
      isAdmin={getUserRole(userData) === 'admin'}
      onLogout={handleLogout}
      userData={userData}
      onAdminClick={() => navigateTo('auth_login')}
      onNavItemClick={handleNavItemClick}
    >
      {renderSection()}
    </Layout>
  );
}

export default App;
