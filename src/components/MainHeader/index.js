import React, { useEffect, useState } from 'react';
import { useSelector, useDispatch, useStore } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, KeyRound, User, Menu, Palette, BookOpen } from 'lucide-react';
import { Button } from '../ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '../ui/dropdown-menu';
import { logout } from '../../containers/Auth/actions';
import { getMyInfo } from '../../containers/User/actions';
import { selectUser } from '../../containers/User/selectors';
import BrandIdentity from '../BrandIdentity';
import { toast } from 'sonner';
import { getErrorMessage } from '../../utils/error';
import { getToken } from '../../utils/auth';
import { selectToken } from '../../containers/Auth/selectors';
import { useLayout } from '../../design-system/layouts/context';
const MainHeader = () => {
  const { mobileOpen, setMobileOpen } = useLayout();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const store = useStore();
  const reportError = error => {
    const err = error.failure?.err ?? error;
    if (err.status !== 401) toast.error(getErrorMessage(err), { id: 'session-error' });
  };
  const user = useSelector(selectUser);
  const token = useSelector(selectToken);
  const [restoringAuth, setRestoringAuth] = useState(!token);
  useEffect(() => {
    let active = true;
    // 公开页面不会经过 PrivateRoute，也需要从已有缓存恢复登录态。
    getToken(dispatch, store.getState)
      .catch(() => {
        // 无会话时继续公开浏览，不强制跳转登录。
      })
      .finally(() => {
        if (active) setRestoringAuth(false);
      });
    return () => {
      active = false;
    };
  }, [dispatch, store]);
  useEffect(() => {
    if (token && !user.id && !user.hasRequestedMyInfo) dispatch(getMyInfo()).catch(reportError);
  }, [dispatch, token, user.id, user.hasRequestedMyInfo]);
  return (
    <header className="fixed inset-x-0 top-0 z-40 flex h-[var(--header-height)] items-center justify-between gap-3 border-b bg-card px-4">
      <div className="flex min-w-0 items-center gap-2">
        <Button variant="ghost" size="icon" className="ds-navigation-trigger shrink-0" onClick={() => setMobileOpen(true)} aria-label="打开导航" aria-expanded={mobileOpen} aria-controls="main-navigation-drawer">
          <Menu />
        </Button>
        <Link to="/" className="min-w-0 text-base font-semibold md:text-lg">
          <BrandIdentity />
        </Link>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {import.meta.env.DEV && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="开发工具" title="开发工具">
                <Palette className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link to="/design-playground">
                  <Palette />
                  设计系统
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/getting-started">
                  <BookOpen />
                  使用向导
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {token ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost">
                <User className="size-4" />
                {user.username || '当前用户'}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => navigate('/change-password')}>
                <KeyRound />
                修改密码
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => dispatch(logout()).catch(reportError)}>
                <LogOut />
                退出登录
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : restoringAuth ? (
          <span role="status" className="text-xs text-muted-foreground">
            正在恢复登录状态…
          </span>
        ) : (
          <Button variant="outline" size="sm" asChild>
            <Link to="/login">登录</Link>
          </Button>
        )}
      </div>
    </header>
  );
};
export default MainHeader;
