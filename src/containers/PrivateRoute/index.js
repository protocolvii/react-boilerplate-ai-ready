import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useStore } from 'react-redux';
import { getToken } from '../../utils/auth';
import { getErrorMessage } from '../../utils/error';
import { Button } from '../../components/ui/button';
const PrivateRoute = ({ route }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const store = useStore();
  const [failure, setFailure] = useState('');
  const [attempt, retry] = useState(0);
  const [auth, setAuth] = useState(false);

  useEffect(() => {
    let active = true;

    const checkAuth = async () => {
      try {
        await getToken(dispatch, store.getState);
        if (active) {
          setFailure('');
          setAuth(true);
        }
      } catch (e) {
        if (!active) return;
        if (e.status === 401) navigate('/login', { replace: true, state: { from: location } });
        else setFailure(getErrorMessage(e));
      }
    };
    checkAuth();
    return () => {
      active = false;
    };
  }, [dispatch, store, navigate, location, attempt]);
  if (failure)
    return (
      <div role="alert">
        {failure} <Button onClick={() => retry(attempt + 1)}>重试</Button>
      </div>
    );
  if (!auth) return null;

  const Component = route.component;
  return <Component route={route} />;
};

export default PrivateRoute;
